package com.Salbeau

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.google.firebase.messaging.FirebaseMessaging
import org.json.JSONObject

class SalbeauFCMModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    init {
        activeReactContext = reactContext
    }

    companion object {
        @Volatile
        private var activeReactContext: ReactApplicationContext? = null

        fun emitTokenRefresh(token: String) {
            val ctx = activeReactContext ?: return
            if (!ctx.hasActiveReactInstance()) return
            ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("SalbeauFCMTokenRefresh", token)
        }

        fun emitForegroundMessage(title: String, body: String, data: Map<String, String>) {
            val ctx = activeReactContext ?: return
            if (!ctx.hasActiveReactInstance()) return
            val payload = Arguments.createMap().apply {
                putString("title", title)
                putString("body", body)
                val dataMap = Arguments.createMap()
                for ((k, v) in data) {
                    dataMap.putString(k, v)
                }
                putMap("data", dataMap)
            }
            ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("SalbeauFCMMessage", payload)
        }
    }

    override fun getName(): String = "SalbeauFCM"

    @ReactMethod
    fun getFCMToken(promise: Promise) {
        FirebaseMessaging.getInstance().token
            .addOnSuccessListener { token -> promise.resolve(token) }
            .addOnFailureListener { e -> promise.reject("FCM_TOKEN_ERROR", e.message, e) }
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
    fun unsubscribeFromTopic(topic: String, promise: Promise) {
        if (topic.isBlank()) {
            promise.resolve(false)
            return
        }
        FirebaseMessaging.getInstance().unsubscribeFromTopic(topic)
            .addOnSuccessListener { promise.resolve(true) }
            .addOnFailureListener { e -> promise.reject("FCM_TOPIC_ERROR", e.message, e) }
    }

    @ReactMethod
    fun displayNotification(title: String, body: String, data: ReadableMap?, promise: Promise) {
        try {
            val dataMap = mutableMapOf<String, String>()
            if (data != null) {
                val iterator = data.keySetIterator()
                while (iterator.hasNextKey()) {
                    val key = iterator.nextKey()
                    val valStr = when (data.getType(key).name) {
                        "String" -> data.getString(key) ?: ""
                        "Number" -> data.getDouble(key).toString()
                        "Boolean" -> data.getBoolean(key).toString()
                        else -> ""
                    }
                    if (valStr.isNotEmpty()) dataMap[key] = valStr
                }
            }
            SalbeauFirebaseMessagingService.showSystemNotification(reactContext, title, body, dataMap)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("FCM_DISPLAY_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun getInitialNotification(promise: Promise) {
        try {
            val activity = currentActivity
            val intent = activity?.intent
            val rawJson = intent?.getStringExtra(SalbeauFirebaseMessagingService.EXTRA_NOTIFICATION_DATA)
            if (rawJson.isNullOrBlank()) {
                promise.resolve(null)
                return
            }
            intent.removeExtra(SalbeauFirebaseMessagingService.EXTRA_NOTIFICATION_DATA)
            val json = JSONObject(rawJson)
            val map = Arguments.createMap()
            val keys = json.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                map.putString(k, json.optString(k, ""))
            }
            promise.resolve(map)
        } catch (e: Exception) {
            promise.resolve(null)
        }
    }
}
