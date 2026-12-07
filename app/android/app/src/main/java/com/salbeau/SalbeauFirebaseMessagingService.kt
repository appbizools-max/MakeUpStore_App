package com.Salbeau

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import com.facebook.react.ReactApplication
import com.facebook.react.bridge.Arguments
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class SalbeauFirebaseMessagingService : FirebaseMessagingService() {

  override fun onNewToken(token: String) {
    super.onNewToken(token)
    try {
      val reactApp = application as? ReactApplication
      val reactContext = reactApp?.reactNativeHost?.reactInstanceManager?.currentReactContext
      if (reactContext != null && reactContext.hasActiveReactInstance()) {
        val params = Arguments.createMap().apply { putString("token", token) }
        reactContext
          .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
          .emit("SalbeauFCMTokenRefresh", params)
      }
    } catch (_: Exception) {
    }
  }

  override fun onMessageReceived(remoteMessage: RemoteMessage) {
    super.onMessageReceived(remoteMessage)
    val title = remoteMessage.notification?.title ?: remoteMessage.data["title"] ?: "Salbeau Update"
    val body = remoteMessage.notification?.body ?: remoteMessage.data["body"] ?: ""

    // Emit to JS foreground listener if app is active
    try {
      val reactApp = application as? ReactApplication
      val reactContext = reactApp?.reactNativeHost?.reactInstanceManager?.currentReactContext
      if (reactContext != null && reactContext.hasActiveReactInstance()) {
        val dataMap = Arguments.createMap()
        remoteMessage.data.forEach { (k, v) -> dataMap.putString(k, v) }
        val payload = Arguments.createMap().apply {
          putString("title", title)
          putString("body", body)
          putMap("data", dataMap)
        }
        reactContext
          .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
          .emit("SalbeauFCMNotification", payload)
      }
    } catch (_: Exception) {
    }

    // Show Android system tray notification
    showSystemNotification(title, body, remoteMessage.data)
  }

  private fun showSystemNotification(title: String, body: String, data: Map<String, String>) {
    val channelId = "salbeau_orders"
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(
        channelId,
        "Salbeau Orders & Updates",
        NotificationManager.IMPORTANCE_HIGH
      ).apply {
        description = "Live order tracking, delivery updates, and B2B verification alerts"
        enableVibration(true)
      }
      manager.createNotificationChannel(channel)
    }

    val intent = Intent(this, MainActivity::class.java).apply {
      addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      data.forEach { (k, v) -> putExtra(k, v) }
    }

    val pendingFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      PendingIntent.FLAG_ONE_SHOT or PendingIntent.FLAG_IMMUTABLE
    } else {
      PendingIntent.FLAG_ONE_SHOT
    }
    val pendingIntent = PendingIntent.getActivity(this, System.currentTimeMillis().toInt(), intent, pendingFlags)

    val notification = NotificationCompat.Builder(this, channelId)
      .setSmallIcon(R.mipmap.ic_launcher)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setAutoCancel(true)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setContentIntent(pendingIntent)
      .build()

    manager.notify(System.currentTimeMillis().toInt(), notification)
  }
}
