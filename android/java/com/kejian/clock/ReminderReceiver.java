package com.kejian.clock;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

public final class ReminderReceiver extends BroadcastReceiver {
    private static final String CHANNEL = "focus-quiet";
    private static final int REMINDER = 11;

    static void schedule(Context context, long elapsedTime, String label) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        PendingIntent pending = pending(context, label, PendingIntent.FLAG_UPDATE_CURRENT);
        if (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()) {
            try {
                alarms.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, elapsedTime, pending);
                return;
            } catch (SecurityException ignored) {
                // The permission can be revoked between checking and scheduling.
            }
        }
        alarms.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, elapsedTime, pending);
    }

    static void cancel(Context context) {
        PendingIntent existing = pending(context, "", PendingIntent.FLAG_NO_CREATE);
        if (existing != null) context.getSystemService(AlarmManager.class).cancel(existing);
    }

    private static PendingIntent pending(Context context, String label, int flag) {
        Intent intent = new Intent(context, ReminderReceiver.class).putExtra("label", label);
        return PendingIntent.getBroadcast(context, REMINDER, intent, flag | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (Build.VERSION.SDK_INT >= 33 &&
                context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return;
        NotificationManager notifications = context.getSystemService(NotificationManager.class);
        NotificationChannel channel = new NotificationChannel(CHANNEL, "计时结束", NotificationManager.IMPORTANCE_DEFAULT);
        channel.setSound(null, null);
        channel.enableVibration(true);
        notifications.createNotificationChannel(channel);
        PendingIntent open = PendingIntent.getActivity(context, REMINDER,
            new Intent(context, ClockActivity.class).putExtra("openFocus", true),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification message = new Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.clock_icon)
            .setContentTitle(intent.getStringExtra("label"))
            .setContentText("打开翻页时钟.Xi查看本次计时")
            .setContentIntent(open)
            .setAutoCancel(true)
            .build();
        notifications.notify(REMINDER, message);
    }
}
