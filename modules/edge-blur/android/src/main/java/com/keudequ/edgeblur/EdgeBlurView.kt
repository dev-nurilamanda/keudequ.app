package com.keudequ.edgeblur

import android.content.Context
import android.graphics.BlendMode
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.RenderEffect
import android.graphics.RenderNode
import android.graphics.Shader
import android.os.Build
import android.view.View
import androidx.annotation.RequiresApi
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView
import kotlin.math.ceil
import kotlin.math.floor

/**
 * Isi yang makin kabur ke tepi bawah, tanpa garis batas (Android 12+; di bawahnya digambar biasa).
 *
 * Isi digambar tajam, lalu ditimpa beberapa salinan yang makin kabur. Tiap salinan muncul perlahan lewat
 * gradasi, dan gradasinya saling menyambung.
 *
 * Supaya ringan saat digulir: isi di tepi bawah dipotret sekali saja dalam ukuran separuh, lalu semua salinan dibuat
 * dari potret itu (dulu tiap salinan menggambar ulang seluruh isi layar). Tiap salinan hanya setinggi bagian yang
 * terlihat, dan yang paling kabur digambar lebih kecil lagi lalu dibesarkan.
 */
class EdgeBlurView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  /** Kekuatan blur (sigma), mulai muncul, muncul penuh, dan tertutup salinan berikutnya; dalam dp dari atas area blur. `scale` = ukuran gambarnya. */
  private class Step(val sigma: Float, val from: Float, val to: Float, val end: Float, val scale: Float)

  private val steps = listOf(
    Step(0.8f, 0f, 20f, 34f, PHOTO),
    Step(1.9f, 8f, 34f, 50f, PHOTO),
    Step(3.5f, 21f, 50f, 70f, 0.25f),
    Step(6f, 36f, 70f, Float.MAX_VALUE, 0.25f)
  )

  private val density = resources.displayMetrics.density
  private var edge = 0f
  private var painter: Any? = null

  fun setEdge(value: Float) {
    if (value == edge) return
    edge = value
    painter = null
    invalidate()
  }

  // Letak anak diatur React Native, bukan LinearLayout.
  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    setMeasuredDimension(MeasureSpec.getSize(widthMeasureSpec), MeasureSpec.getSize(heightMeasureSpec))
  }

  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) = Unit

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    super.onSizeChanged(w, h, oldw, oldh)
    painter = null
  }

  // Isi berubah atau digulir: salinan yang kabur harus ikut digambar ulang.
  override fun onDescendantInvalidated(child: View, target: View) {
    super.onDescendantInvalidated(child, target)
    if (edge > 0f) invalidate()
  }

  override fun dispatchDraw(canvas: Canvas) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || edge <= 0f || width == 0 || height == 0 || !canvas.isHardwareAccelerated) {
      super.dispatchDraw(canvas)
      return
    }
    val p = painter as? Painter ?: Painter().also { painter = it }
    val recording = p.content.beginRecording(width, height)
    try {
      super.dispatchDraw(recording)
    } finally {
      p.content.endRecording()
    }
    p.draw(canvas)
  }

  @RequiresApi(Build.VERSION_CODES.S)
  private inner class Painter {
    // Ukuran view disimpan dulu: di dalam blok RenderNode, `width`/`height`/`top` berarti milik RenderNode (0).
    // Itu yang membuat semua isi hilang di build #97.
    private val viewWidth = width
    private val viewHeight = height
    val content = RenderNode("EdgeBlur isi")

    private val start = viewHeight - edge * density

    /** Potret isi di tepi bawah, mulai dari `photoTop` sampai tepi layar. */
    private val photo = RenderNode("EdgeBlur potret")
    private val photoTop = maxOf(0, floor(start - 2f * steps[0].sigma * density).toInt())
    private val photoWidth = ceil(viewWidth * PHOTO).toInt()
    private val photoHeight = ceil((viewHeight - photoTop) * PHOTO).toInt()

    private val layers = steps.map { Layer(it) }

    init {
      content.setPosition(0, 0, viewWidth, viewHeight)
      photo.setPosition(0, 0, photoWidth, maxOf(0, photoHeight))
      // Disimpan sebagai gambar jadi: salinannya tidak menggambar ulang isi layar.
      photo.setUseCompositingLayer(true, null)
    }

    fun draw(canvas: Canvas) {
      canvas.drawRenderNode(content)
      if (photoHeight <= 0) return
      val c = photo.beginRecording(photoWidth, photoHeight)
      try {
        c.scale(PHOTO, PHOTO)
        c.translate(0f, -photoTop.toFloat())
        c.drawRenderNode(content)
      } finally {
        photo.endRecording()
      }
      for (layer in layers) layer.draw(canvas)
    }

    private fun drawPhoto(c: Canvas) {
      c.save()
      c.translate(0f, photoTop.toFloat())
      c.scale(1f / PHOTO, 1f / PHOTO)
      c.drawRenderNode(photo)
      c.restore()
    }

    private inner class Layer(step: Step) {
      private val scale = step.scale
      // Dilebihkan sedikit, supaya blur di pinggirnya tetap mengambil isi di sekitarnya.
      private val spare = 2f * step.sigma * density
      private val bandTop = maxOf(0, floor(start + step.from * density - spare).toInt())
      private val bandBottom = minOf(viewHeight.toFloat(), start + step.end * density) + spare
      private val bandWidth = ceil(viewWidth * scale).toInt()
      private val bandHeight = ceil((bandBottom - bandTop) * scale).toInt()
      private val node = RenderNode("EdgeBlur ${step.sigma}")

      init {
        node.setPosition(0, 0, bandWidth, maxOf(0, bandHeight))
        node.setRenderEffect(effect(step))
      }

      private fun effect(step: Step): RenderEffect {
        // Android menghitung sigma = radius * 0,57735 + 0,5.
        val radius = maxOf(0.1f, (step.sigma * density * scale - 0.5f) / 0.57735f)
        val blur = RenderEffect.createBlurEffect(radius, radius, Shader.TileMode.CLAMP)
        val mask = RenderEffect.createShaderEffect(
          LinearGradient(
            0f, (start + step.from * density - bandTop) * scale, 0f, (start + step.to * density - bandTop) * scale,
            Color.TRANSPARENT, Color.BLACK, Shader.TileMode.CLAMP
          )
        )
        return RenderEffect.createBlendModeEffect(blur, mask, BlendMode.DST_IN)
      }

      fun draw(canvas: Canvas) {
        if (bandHeight <= 0) return
        val c = node.beginRecording(bandWidth, bandHeight)
        try {
          c.scale(scale, scale)
          c.translate(0f, -bandTop.toFloat())
          drawPhoto(c)
          // Di bawah tepi layar tidak ada isi, jadi blurnya menipis dan tulisan tajam mengintip. Isinya dicerminkan ke sana.
          if (bandBottom > viewHeight) {
            c.translate(0f, 2f * viewHeight)
            c.scale(1f, -1f)
            drawPhoto(c)
          }
        } finally {
          node.endRecording()
        }
        canvas.save()
        canvas.translate(0f, bandTop.toFloat())
        canvas.scale(1f / scale, 1f / scale)
        canvas.drawRenderNode(node)
        canvas.restore()
      }
    }
  }

  private companion object {
    /** Ukuran potret dibanding layar. Blur menghapus detail, jadi separuh sudah cukup. */
    const val PHOTO = 0.5f
  }
}
