// Android home screen widget. Widgets cannot be drawn from Blood, so this part is Kotlin.
const { withAndroidManifest, withDangerousMod, withMainActivity } = require('expo/config-plugins')
const fs = require('fs')
const path = require('path')

const PKG = 'com.example.notes'
const A = 'xmlns:android="http://schemas.android.com/apk/res/android"'
const text = (id, size, color, extra = '') =>
  `<TextView android:id="@+id/${id}" android:layout_width="match_parent" android:layout_height="wrap_content" android:fontFamily="@font/vt323" android:textSize="${size}sp" android:textColor="${color}" ${extra}/>`

const files = {
  'res/xml/notes_widget.xml': `<appwidget-provider ${A} android:minWidth="180dp" android:minHeight="110dp" android:minResizeWidth="110dp" android:minResizeHeight="80dp" android:targetCellWidth="3" android:targetCellHeight="3" android:resizeMode="horizontal|vertical" android:widgetCategory="home_screen" android:initialLayout="@layout/notes_widget" android:updatePeriodMillis="1800000"/>`,
  'res/drawable/widget_box.xml': `<shape ${A}><solid android:color="#F2160507"/><stroke android:width="3dp" android:color="#E0122E"/></shape>`,
  'res/layout/notes_widget.xml': `<LinearLayout ${A} android:layout_width="match_parent" android:layout_height="match_parent" android:orientation="vertical" android:padding="3dp" android:background="@drawable/widget_box">
${text('header', 20, '#070203', 'android:background="#E0122E" android:paddingStart="8dp" android:text="BLOOD_NOTES.EXE"')}
<FrameLayout android:layout_width="match_parent" android:layout_height="match_parent">
<ListView android:id="@+id/list" android:layout_width="match_parent" android:layout_height="match_parent" android:divider="#6E0715" android:dividerHeight="2dp"/>
${text('empty', 20, '#FF9AA5', 'android:padding="8dp" android:text="no notes yet"')}
</FrameLayout></LinearLayout>`,
  'res/layout/notes_widget_item.xml': `<LinearLayout ${A} android:id="@+id/item" android:layout_width="match_parent" android:layout_height="wrap_content" android:orientation="vertical" android:padding="8dp">
${text('title', 22, '#E0122E')}
${text('body', 18, '#FF9AA5')}
</LinearLayout>`,
  'java/NotesWidget.kt': `package ${PKG}

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

class NotesWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    for (id in ids) {
      val views = RemoteViews(context.packageName, R.layout.notes_widget)
      val service = Intent(context, NotesWidgetService::class.java)
      service.data = Uri.parse("notes://widget/$id")
      views.setRemoteAdapter(R.id.list, service)
      views.setEmptyView(R.id.list, R.id.empty)
      val open = Intent(context, MainActivity::class.java)
      val tap = PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE)
      views.setOnClickPendingIntent(R.id.header, tap)
      views.setOnClickPendingIntent(R.id.empty, tap)
      views.setPendingIntentTemplate(R.id.list, tap)
      manager.updateAppWidget(id, views)
    }
    manager.notifyAppWidgetViewDataChanged(ids, R.id.list)
  }

  companion object {
    fun refresh(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, NotesWidget::class.java))
      manager.notifyAppWidgetViewDataChanged(ids, R.id.list)
    }
  }
}

class NotesWidgetService : RemoteViewsService() {
  override fun onGetViewFactory(intent: Intent): RemoteViewsFactory = Factory(applicationContext)
}

private class Factory(val context: Context) : RemoteViewsService.RemoteViewsFactory {
  private var notes = JSONArray()

  override fun onDataSetChanged() {
    for (name in listOf("blood-native.json", "blood-native.json.pending")) {
      try {
        val saved = JSONObject(File(context.filesDir, name).readText())
        notes = JSONArray(saved.getString("notes"))
        return
      } catch (e: Exception) {}
    }
  }

  private fun cut(s: String): String {
    if (s.length <= 4000) return s
    val end = if (Character.isHighSurrogate(s[3999])) 3999 else 4000
    return s.substring(0, end) + "…"
  }

  override fun getViewAt(position: Int): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.notes_widget_item)
    val note = notes.optJSONObject(position) ?: return views
    views.setTextViewText(R.id.title, note.optString("title").ifEmpty { "untitled" })
    views.setTextViewText(R.id.body, cut(note.optString("body")))
    views.setOnClickFillInIntent(R.id.item, Intent())
    return views
  }

  override fun getCount() = notes.length()
  override fun getItemId(position: Int) = notes.optJSONObject(position)?.optLong("id") ?: position.toLong()
  override fun hasStableIds() = true
  override fun getViewTypeCount() = 1
  override fun getLoadingView(): RemoteViews? = null
  override fun onCreate() {}
  override fun onDestroy() {}
}
`,
}

module.exports = (config) => {
  config = withDangerousMod(config, ['android', (c) => {
    const main = path.join(c.modRequest.platformProjectRoot, 'app/src/main')
    const put = (to, data) => {
      fs.mkdirSync(path.dirname(path.join(main, to)), { recursive: true })
      fs.writeFileSync(path.join(main, to), data)
    }
    for (const [name, data] of Object.entries(files)) {
      put(name.startsWith('java/') ? `java/${PKG.replace(/\./g, '/')}/${name.slice(5)}` : name, data)
    }
    put('res/font/vt323.ttf', fs.readFileSync(path.join(c.modRequest.projectRoot, 'assets/VT323.ttf')))
    return c
  }])
  config = withAndroidManifest(config, (c) => {
    const app = c.modResults.manifest.application[0]
    app.receiver = [...(app.receiver || []).filter((r) => r.$['android:name'] !== '.NotesWidget'), {
      $: { 'android:name': '.NotesWidget', 'android:exported': 'false', 'android:label': 'Blood Notes' },
      'intent-filter': [{ action: [{ $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } }] }],
      'meta-data': [{ $: { 'android:name': 'android.appwidget.provider', 'android:resource': '@xml/notes_widget' } }],
    }]
    app.service = [...(app.service || []).filter((s) => s.$['android:name'] !== '.NotesWidgetService'), {
      $: { 'android:name': '.NotesWidgetService', 'android:exported': 'false', 'android:permission': 'android.permission.BIND_REMOTEVIEWS' },
    }]
    return c
  })
  // Refresh the widget when the app is left, after the pending save is on disk.
  return withMainActivity(config, (c) => {
    if (!c.modResults.contents.includes('NotesWidget.refresh')) {
      c.modResults.contents = c.modResults.contents.trimEnd().replace(/}$/, `
  override fun onStop() {
    super.onStop()
    val app = applicationContext
    android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({ NotesWidget.refresh(app) }, 1000)
  }
}
`)
    }
    return c
  })
}
