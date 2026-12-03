package com.kejian.clock;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

public class ClockWidget extends AppWidgetProvider {
    public static final class Calendar extends ClockWidget {}
    public static final class Minimal extends ClockWidget {}
    public static final class Rabbit extends ClockWidget {}
    public static final class Lcd extends ClockWidget {}

    static Class<? extends ClockWidget> provider(String style) {
        switch (style) {
            case "calendar": return Calendar.class;
            case "minimal": return Minimal.class;
            case "rabbit": return Rabbit.class;
            case "lcd": return Lcd.class;
            default: return ClockWidget.class;
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        PendingIntent openClock = PendingIntent.getActivity(context, 0,
            new Intent(context, ClockActivity.class), PendingIntent.FLAG_IMMUTABLE);
        for (int id : ids) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.clock_widget);
            style(views);
            views.setOnClickPendingIntent(R.id.widget_root, openClock);
            manager.updateAppWidget(id, views);
        }
    }

    private void style(RemoteViews views) {
        int background = R.drawable.widget_background;
        int digits = 0xfff1f2ef;
        int date = 0xffb1b7ae;
        String mark = "";
        if (this instanceof Calendar) {
            background = R.drawable.widget_calendar;
            digits = 0xff503224;
            date = 0xff64412e;
            mark = "日历";
        } else if (this instanceof Minimal) {
            background = R.drawable.widget_minimal;
            digits = 0xff181918;
            date = 0xff484d47;
        } else if (this instanceof Rabbit) {
            background = R.drawable.widget_rabbit;
            mark = "🐇";
            date = 0xfff1f2ef;
        } else if (this instanceof Lcd) {
            background = R.drawable.widget_lcd;
            digits = 0xff252c20;
            date = 0xff343d2e;
        }
        views.setInt(R.id.widget_root, "setBackgroundResource", background);
        views.setTextColor(R.id.widget_time, digits);
        views.setTextColor(R.id.widget_date, date);
        views.setTextColor(R.id.widget_mark, digits);
        views.setTextViewText(R.id.widget_mark, mark);
        views.setViewVisibility(R.id.widget_mark, mark.isEmpty() ? android.view.View.GONE : android.view.View.VISIBLE);
    }
}
