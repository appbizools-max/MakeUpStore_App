package com.Salbeau

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.google.firebase.messaging.FirebaseMessaging

class SalbeauFCMModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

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
}
