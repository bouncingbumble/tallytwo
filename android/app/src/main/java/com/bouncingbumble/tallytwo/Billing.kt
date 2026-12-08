package com.bouncingbumble.tallytwo

import android.app.Activity
import android.content.Context
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClient.BillingResponseCode
import com.android.billingclient.api.BillingClient.ProductType
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import com.android.billingclient.api.acknowledgePurchase
import com.android.billingclient.api.queryProductDetails
import com.android.billingclient.api.queryPurchasesAsync
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

/**
 * The full game unlock on Google Play, a one-time product (docs/SHELL.md §5b), like Store.swift.
 * Every purchase is acknowledged as soon as it is seen: Play refunds one left unacknowledged for
 * three days. A pending one (cash, bank transfer) unlocks when Play reports it purchased.
 */
class Billing(context: Context, private val scope: CoroutineScope) : PurchasesUpdatedListener {
  companion object {
    const val PRODUCT_ID = "tallytwo.fullgame"
  }

  private val client = BillingClient.newBuilder(context)
    .setListener(this)
    .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
    .build()

  /** The open purchase sheet's outcome: "purchased", "cancelled", "pending" or "failed", and owned. */
  private var buying: CompletableDeferred<Pair<String, Boolean>>? = null

  private suspend fun connected(): Boolean {
    if (client.isReady) return true
    val done = CompletableDeferred<Boolean>()
    client.startConnection(object : BillingClientStateListener {
      override fun onBillingSetupFinished(result: BillingResult) {
        done.complete(result.responseCode == BillingResponseCode.OK)
      }

      override fun onBillingServiceDisconnected() {
        done.complete(false)
      }
    })
    return withTimeoutOrNull(5_000) { done.await() } ?: false
  }

  private suspend fun details(): ProductDetails? {
    if (!connected()) return null
    val product = QueryProductDetailsParams.Product.newBuilder()
      .setProductId(PRODUCT_ID)
      .setProductType(ProductType.INAPP)
      .build()
    val params = QueryProductDetailsParams.newBuilder().setProductList(listOf(product)).build()
    return client.queryProductDetails(params).productDetailsList?.firstOrNull()
  }

  /** The localized price ("$1.99", "Rp 30.000"), or null when the store has no such product. */
  suspend fun price(): String? = details()?.oneTimePurchaseOfferDetails?.formattedPrice

  /** Owned from Play's own purchase list (acknowledging any purchase not yet acknowledged); null when Play can't be asked. */
  suspend fun owned(): Boolean? {
    if (!connected()) return null
    val params = QueryPurchasesParams.newBuilder().setProductType(ProductType.INAPP).build()
    val result = client.queryPurchasesAsync(params)
    if (result.billingResult.responseCode != BillingResponseCode.OK) return null
    val mine = result.purchasesList.filter { PRODUCT_ID in it.products && it.purchaseState == Purchase.PurchaseState.PURCHASED }
    mine.forEach { acknowledge(it) }
    return mine.isNotEmpty()
  }

  suspend fun buy(activity: Activity): Pair<String, Boolean> {
    val product = details() ?: return "failed" to false
    val params = BillingFlowParams.newBuilder()
      .setProductDetailsParamsList(listOf(BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(product).build()))
      .build()
    val outcome = CompletableDeferred<Pair<String, Boolean>>()
    buying = outcome
    return when (client.launchBillingFlow(activity, params).responseCode) {
      BillingResponseCode.OK -> outcome.await()
      BillingResponseCode.ITEM_ALREADY_OWNED -> "purchased" to true
      BillingResponseCode.USER_CANCELED -> "cancelled" to false
      else -> "failed" to false
    }.also { buying = null }
  }

  override fun onPurchasesUpdated(result: BillingResult, purchases: List<Purchase>?) {
    val mine = purchases.orEmpty().filter { PRODUCT_ID in it.products }
    val outcome = when (result.responseCode) {
      BillingResponseCode.OK -> when {
        mine.any { it.purchaseState == Purchase.PurchaseState.PURCHASED } -> "purchased" to true
        mine.any { it.purchaseState == Purchase.PurchaseState.PENDING } -> "pending" to false
        else -> "failed" to false
      }
      BillingResponseCode.ITEM_ALREADY_OWNED -> "purchased" to true
      BillingResponseCode.USER_CANCELED -> "cancelled" to false
      else -> "failed" to false
    }
    scope.launch {
      mine.filter { it.purchaseState == Purchase.PurchaseState.PURCHASED }.forEach { acknowledge(it) }
      buying?.complete(outcome)
    }
  }

  private suspend fun acknowledge(purchase: Purchase) {
    if (purchase.isAcknowledged) return
    client.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(purchase.purchaseToken).build())
  }
}
