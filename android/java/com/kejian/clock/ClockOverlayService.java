package com.kejian.clock;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.os.IBinder;
import android.os.ResultReceiver;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextClock;
import android.widget.TextView;
import java.io.IOException;
import java.io.InputStream;
import java.util.Objects;

public final class ClockOverlayService extends Service {
    private static final String CHANNEL = "floating-clock";
    private static final String STOP = "com.kejian.clock.STOP_OVERLAY";
    private static volatile ClockOverlayService visible;
    private WindowManager manager;
    private View overlay;
    private LinearLayout tiles;
    private TextClock hour;
    private TextClock minute;
    private TextClock second;
    private Appearance appearance;

    static final class Appearance {
        final String wallpaper;
        final boolean seconds;
        final boolean use24;

        Appearance(String wallpaper, boolean seconds, boolean use24) {
            this.wallpaper = wallpaper;
            this.seconds = seconds;
            this.use24 = use24;
        }
    }

    static boolean isVisible() { return visible != null; }

    static void updateAppearance(Appearance appearance) {
        ClockOverlayService current = visible;
        if (current != null) current.applyAppearance(appearance);
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        ResultReceiver result = intent == null ? null : intent.getParcelableExtra("overlayResult");
        if (intent != null && STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        startForeground(12, notification());
        if (!Settings.canDrawOverlays(this)) {
            if (result != null) result.send(0, null);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (overlay == null) attachClock();
        if (overlay != null && intent != null) {
            applyAppearance(new Appearance(intent.getStringExtra("wallpaper"),
                intent.getBooleanExtra("seconds", false), intent.getBooleanExtra("use24", true)));
        }
        if (result != null) result.send(overlay == null ? 0 : 1, null);
        return START_NOT_STICKY;
    }

    private Notification notification() {
        NotificationManager notifications = getSystemService(NotificationManager.class);
        notifications.createNotificationChannel(new NotificationChannel(CHANNEL, "悬浮时钟", NotificationManager.IMPORTANCE_LOW));
        PendingIntent stop = PendingIntent.getService(this, 12, new Intent(this, ClockOverlayService.class).setAction(STOP),
            PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this, CHANNEL)
            .setContentTitle("翻页时钟.Xi")
            .setSmallIcon(R.drawable.clock_icon)
            .setOngoing(true)
            .addAction(new Notification.Action.Builder(null, "关闭", stop).build())
            .build();
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()));
    }

    private void attachClock() {
        manager = getSystemService(WindowManager.class);
        WindowManager.LayoutParams layout = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY, WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT);
        layout.gravity = Gravity.TOP | Gravity.LEFT;
        layout.x = Math.max(0, getResources().getDisplayMetrics().widthPixels - dp(115));
        layout.y = dp(49);

        FrameLayout frame = new FrameLayout(this);
        tiles = new LinearLayout(this);
        tiles.setOrientation(LinearLayout.VERTICAL);
        tiles.setGravity(Gravity.CENTER_HORIZONTAL);
        tiles.setPadding(dp(11), dp(12), dp(11), dp(12));
        Typeface type = Typeface.createFromAsset(getAssets(), "media/anton.ttf");
        hour = clockTile(type, "HH", 70, 43);
        minute = clockTile(type, "mm", 70, 43);
        second = clockTile(type, "ss", 22, 15);
        frame.addView(tiles, new FrameLayout.LayoutParams(dp(92), dp(172)));

        TextView close = new TextView(this);
        close.setText("×");
        close.setTextSize(19);
        close.setTextColor(0xffeef0ea);
        close.setGravity(Gravity.CENTER);
        close.setBackground(rounded(0xe0252723, 10));
        close.setContentDescription("关闭悬浮时钟");
        close.setOnClickListener(view -> stopSelf());
        close.setVisibility(View.GONE);
        frame.addView(close, new FrameLayout.LayoutParams(dp(27), dp(27), Gravity.TOP | Gravity.RIGHT));
        frame.setOnClickListener(view -> close.setVisibility(close.getVisibility() == View.VISIBLE ? View.GONE : View.VISIBLE));
        frame.setOnTouchListener(new View.OnTouchListener() {
            private float originX;
            private float originY;
            private int initialX;
            private int initialY;
            private boolean moved;
            private final int slop = ViewConfiguration.get(ClockOverlayService.this).getScaledTouchSlop();

            @Override public boolean onTouch(View view, MotionEvent event) {
                if (event.getActionMasked() == MotionEvent.ACTION_DOWN) {
                    originX = event.getRawX();
                    originY = event.getRawY();
                    initialX = layout.x;
                    initialY = layout.y;
                    moved = false;
                } else if (event.getActionMasked() == MotionEvent.ACTION_MOVE) {
                    float dx = event.getRawX() - originX;
                    float dy = event.getRawY() - originY;
                    moved |= Math.abs(dx) > slop || Math.abs(dy) > slop;
                    if (moved) {
                        layout.x = Math.max(0, Math.min(getResources().getDisplayMetrics().widthPixels - frame.getWidth(),
                            initialX + Math.round(dx)));
                        layout.y = Math.max(0, Math.min(getResources().getDisplayMetrics().heightPixels - frame.getHeight(),
                            initialY + Math.round(dy)));
                        manager.updateViewLayout(frame, layout);
                    }
                } else if (event.getActionMasked() == MotionEvent.ACTION_UP && !moved) view.performClick();
                return true;
            }
        });
        try {
            manager.addView(frame, layout);
            overlay = frame;
            visible = this;
        } catch (WindowManager.BadTokenException | SecurityException error) {
            stopSelf();
        }
    }

    private TextClock clockTile(Typeface type, String format, int height, int fontSize) {
        TextClock clock = new TextClock(this);
        clock.setFormat12Hour(format);
        clock.setFormat24Hour(format);
        clock.setTextColor(0xffc4c7c0);
        clock.setTextSize(fontSize);
        clock.setTypeface(type);
        clock.setGravity(Gravity.CENTER);
        clock.setIncludeFontPadding(false);
        clock.setBackground(rounded(0xff131512, 8));
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(dp(height), dp(height));
        params.bottomMargin = dp(4);
        if (format.equals("ss")) {
            params.gravity = Gravity.RIGHT;
            tiles.addView(clock, params);
        } else {
            FrameLayout tile = new FrameLayout(this);
            tile.addView(clock, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
            View seam = new View(this);
            seam.setBackgroundColor(0xff080908);
            tile.addView(seam, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, dp(1), Gravity.CENTER));
            tiles.addView(tile, params);
        }
        return clock;
    }

    private GradientDrawable rounded(int color, int radius) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(color);
        shape.setCornerRadius(dp(radius));
        return shape;
    }

    private void applyAppearance(Appearance next) {
        if (appearance == null || !Objects.equals(appearance.wallpaper, next.wallpaper)) {
            Drawable background = null;
            if (next.wallpaper != null && next.wallpaper.matches("[a-z_]+")) {
                String stem = "ink_swirl".equals(next.wallpaper) ? "ink" : next.wallpaper;
                String asset = ("tide".equals(stem) || "night".equals(stem))
                    ? "media/" + stem + ".png" : "media/ref_wall_" + stem + ".jpg";
                if (!"ink".equals(next.wallpaper)) {
                    try (InputStream input = getAssets().open(asset)) {
                        background = Drawable.createFromStream(input, asset);
                    } catch (IOException ignored) {}
                }
            }
            tiles.setBackground(background != null ? background : rounded(0xff080908, 14));
        }
        if (appearance == null || appearance.use24 != next.use24) {
            String format = next.use24 ? "HH" : "h";
            hour.setFormat12Hour(format);
            hour.setFormat24Hour(format);
        }
        if (appearance == null || appearance.seconds != next.seconds) {
            second.setVisibility(next.seconds ? View.VISIBLE : View.GONE);
            android.view.ViewGroup.LayoutParams size = tiles.getLayoutParams();
            size.height = dp(next.seconds ? 198 : 172);
            tiles.setLayoutParams(size);
        }
        appearance = next;
    }

    @Override public void onDestroy() {
        if (visible == this) visible = null;
        if (overlay != null) manager.removeViewImmediate(overlay);
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
}
