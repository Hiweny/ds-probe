package com.hiweny.probe;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

/** 长任务后台保活：运行时挂常驻通知 + 短时 WakeLock；任务结束发完成通知。 */
public class ProbeService extends Service {
    private static final String CH_RUN = "probe_run";
    private static final String CH_DONE = "probe_done";
    private static final int NID_RUN = 2101;
    private static final int NID_DONE = 2102;
    private PowerManager.WakeLock wakeLock;

    public static void start(Context c) {
        if (c == null) return;
        try {
            Intent i = new Intent(c, ProbeService.class);
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i);
            else c.startService(i);
        } catch (Throwable ignored) {}
    }

    public static void stop(Context c) {
        if (c == null) return;
        try { c.stopService(new Intent(c, ProbeService.class)); } catch (Throwable ignored) {}
    }

    public static void finish(Context c) {
        stop(c);
        notifyDone(c);
    }

    private static void ensureChannels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            NotificationChannel run = new NotificationChannel(CH_RUN, "Probe 任务运行中", NotificationManager.IMPORTANCE_LOW);
            run.setShowBadge(false);
            nm.createNotificationChannel(run);
            NotificationChannel done = new NotificationChannel(CH_DONE, "Probe 任务完成通知", NotificationManager.IMPORTANCE_DEFAULT);
            nm.createNotificationChannel(done);
        } catch (Throwable ignored) {}
    }

    private static PendingIntent openIntent(Context c) {
        Intent i = new Intent(c, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int fl = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) fl |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(c, 0, i, fl);
    }

    public static void notifyDone(Context c) {
        if (c == null) return;
        try {
            ensureChannels(c);
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            Notification.Builder b = (Build.VERSION.SDK_INT >= 26)
                    ? new Notification.Builder(c, CH_DONE) : new Notification.Builder(c);
            b.setContentTitle("Probe Kit 任务已完成")
                    .setContentText("探测已结束，点此回到控制台查看结果 / 导出 JSON")
                    .setSmallIcon(android.R.drawable.ic_dialog_info)
                    .setAutoCancel(true)
                    .setContentIntent(openIntent(c));
            nm.notify(NID_DONE, b.build());
        } catch (Throwable ignored) {}
    }

    @Override public void onCreate() {
        super.onCreate();
        ensureChannels(this);
        Notification.Builder b = (Build.VERSION.SDK_INT >= 26)
                ? new Notification.Builder(this, CH_RUN) : new Notification.Builder(this);
        b.setContentTitle("Probe Kit 任务运行中")
                .setContentText("长任务正在后台执行，完成后会通知你")
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setOngoing(true)
                .setContentIntent(openIntent(this));
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NID_RUN, b.build(), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            else startForeground(NID_RUN, b.build());
        } catch (Throwable t) {
            try { startForeground(NID_RUN, b.build()); } catch (Throwable ignored) {}
        }
        try {
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ProbeKit:task");
            wakeLock.acquire(15 * 60 * 1000L);   // 最多保活 15 分钟
        } catch (Throwable ignored) {}
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        return START_NOT_STICKY;
    }

    @Override public void onDestroy() {
        try { if (wakeLock != null && wakeLock.isHeld()) wakeLock.release(); } catch (Throwable ignored) {}
        wakeLock = null;
        try { if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE); else stopForeground(true); } catch (Throwable ignored) {}
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
