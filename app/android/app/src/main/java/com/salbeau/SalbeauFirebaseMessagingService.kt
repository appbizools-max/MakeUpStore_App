package com.Salbeau

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import androidx.core.app.NotificationCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONObject

class SalbeauFirebaseMessagingService : FirebaseMessagingService() {

    companion object {
        const val CHANNEL_ID = "salbeau_notifications"
        const val CHANNEL_NAME = "Salbeau Orders & Offers"
        const val EXTRA_NOTIFICATION_DATA = "salbeau_notification_data"

        fun ensureNotificationChannel(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                if (manager.getNotificationChannel(CHANNEL_ID) == null) {
                    val channel = NotificationChannel(
                        CHANNEL_ID,
                        CHANNEL_NAME,
                        NotificationManager.IMPORTANCE_HIGH
                    ).apply {
                        description = "Order updates, B2B verification alerts, and exclusive offers"
                        enableVibration(true)
                    }
                    manager.createNotificationChannel(channel)
                }
            }
        }

        fun showSystemNotification(
            context: Context,
            title: String,
            body: String,
            data: Map<String, String> = emptyMap()
        ) {
            ensureNotificationChannel(context)

            val launchIntent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
                if (data.isNotEmpty()) {
                    putExtra(EXTRA_NOTIFICATION_DATA, JSONObject(data).toString())
                }
            }

            val requestCode = (System.currentTimeMillis() % Int.MAX_VALUE).toInt()
            val pendingIntentFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            } else {
                PendingIntent.FLAG_UPDATE_CURRENT
            }
            val pendingIntent = PendingIntent.getActivity(context, requestCode, launchIntent, pendingIntentFlags)

            val builder = NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title.ifBlank { "Salbeau" })
                .setContentText(body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)

            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.notify(requestCode, builder.build())
        }
    }

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        SalbeauFCMModule.emitTokenRefresh(token)
    }

    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        super.onMessageReceived(remoteMessage)

        val title = remoteMessage.notification?.title
            ?: remoteMessage.data["title"]
            ?: "Salbeau"
        val body = remoteMessage.notification?.body
            ?: remoteMessage.data["body"]
            ?: remoteMessage.data["message"]
            ?: ""

        // Show Android tray notification even if app is in foreground or background
        if (title.isNotBlank() || body.isNotBlank()) {
            showSystemNotification(applicationContext, title, body, remoteMessage.data)
        }

        // Also notify React Native JS listener if active
        SalbeauFCMModule.emitForegroundMessage(title, body, remoteMessage.data)
    }
}
