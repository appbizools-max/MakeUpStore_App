package com.Salbeau

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.google.firebase.messaging.FirebaseMessaging

class SalbeauFCMModule(private val reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "SalbeauFCM"

  @ReactMethod
  fun getFCMToken(promise: Promise) {
    FirebaseMessaging.getInstance().token
      .addOnSuccessListener { token ->
        promise.resolve(token)
      }
      .addOnFailureListener { e ->
        promise.reject("FCM_TOKEN_ERROR", e.message, e)
      }
  }

  @ReactMethod
  fun subscribeToTopic(topic: String, promise: Promise) {
    if (topic.isBlank()) {
      promise.resolve(false)
      return
    }
    FirebaseMessaging.getInstance().subscribeToTopic(topic)
      .addOnSuccessListener { promise.resolve(true) }
      .addOnFailureListener { e -> promise.reject("FCM_TOPIC_ERROR", e.message, e) }
  }

  @ReactMethod
  fun displayNotification(title: String, message: String, data: ReadableMap?, promise: Promise) {
    try {
      val channelId = "salbeau_orders"
      val manager = reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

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

      val intent = Intent(reactContext, MainActivity::class.java).apply {
        addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        if (data != null) {
          val iterator = data.keySetIterator()
          while (iterator.hasNextKey()) {
            val key = iterator.nextKey()
            putExtra(key, data.getString(key) ?: "")
          }
        }
      }

      val pendingFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        PendingIntent.FLAG_ONE_SHOT or PendingIntent.FLAG_IMMUTABLE
      } else {
        PendingIntent.FLAG_ONE_SHOT
      }
      val pendingIntent = PendingIntent.getActivity(
        reactContext,
        System.currentTimeMillis().toInt(),
        intent,
        pendingFlags
      )

      val notification = NotificationCompat.Builder(reactContext, channelId)
        .setSmallIcon(R.mipmap.ic_launcher)
        .setContentTitle(title)
        .setContentText(message)
        .setStyle(NotificationCompat.BigTextStyle().bigText(message))
        .setAutoCancel(true)
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setContentIntent(pendingIntent)
        .build()

      manager.notify(System.currentTimeMillis().toInt(), notification)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("FCM_LOCAL_NOTIFY_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun getInitialNotification(promise: Promise) {
    try {
      val extras = currentActivity?.intent?.extras
      if (extras == null || extras.isEmpty) {
        promise.resolve(null)
        return
      }
      val map = Arguments.createMap()
      var hasPayload = false
      for (key in extras.keySet()) {
        val value = extras.get(key)
        if (value is String && key != "profile") {
          map.putString(key, value)
          hasPayload = true
        }
      }
      promise.resolve(if (hasPayload) map else null)
    } catch (e: Exception) {
      promise.resolve(null)
    }
  }
}
