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

/**
 * Isi yang makin kabur ke tepi bawah, tanpa garis batas (Android 12+; di bawahnya digambar biasa).
 *
 * Isi digambar tajam, lalu ditimpa beberapa salinan yang makin kabur. Tiap salinan muncul perlahan lewat
 * gradasi, dan gradasinya saling menyambung. Salinan hanya setinggi area blur, bukan satu layar.
 */
class EdgeBlurView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  /** Kekuatan blur (sigma), mulai muncul, dan muncul penuh; dalam dp dari atas area blur. */
  private class Step(val sigma: Float, val from: Float, val to: Float)

  private val steps = listOf(
    Step(0.7f, 0f, 18f),
    Step(1.6f, 10f, 30f),
    Step(3.0f, 20f, 44f),
    Step(5.4f, 32f, 58f),
    Step(9.0f, 44f, 76f)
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

    // Sedikit lebih tinggi dari area blur, supaya blur di batas atas tetap mengambil isi di atasnya.
    private val bandTop = maxOf(0, viewHeight - ceil((edge + 30f) * density).toInt())
    private val start = viewHeight - edge * density - bandTop
    private val layers = steps.map { step ->
      val node = RenderNode("EdgeBlur ${step.sigma}")
      node.setPosition(0, bandTop, viewWidth, viewHeight)
      node.setRenderEffect(effect(step))
      node
    }

    init {
      content.setPosition(0, 0, viewWidth, viewHeight)
    }

    private fun effect(step: Step): RenderEffect {
      // Android menghitung sigma = radius * 0,57735 + 0,5.
      val radius = maxOf(0.1f, (step.sigma * density - 0.5f) / 0.57735f)
      val blur = RenderEffect.createBlurEffect(radius, radius, Shader.TileMode.CLAMP)
      val mask = RenderEffect.createShaderEffect(
        LinearGradient(
          0f, start + step.from * density, 0f, start + step.to * density,
          Color.TRANSPARENT, Color.BLACK, Shader.TileMode.CLAMP
        )
      )
      return RenderEffect.createBlendModeEffect(blur, mask, BlendMode.DST_IN)
    }

    fun draw(canvas: Canvas) {
      canvas.drawRenderNode(content)
      for (layer in layers) {
        val c = layer.beginRecording(viewWidth, viewHeight - bandTop)
        try {
          c.translate(0f, -bandTop.toFloat())
          c.drawRenderNode(content)
        } finally {
          layer.endRecording()
        }
        canvas.drawRenderNode(layer)
      }
    }
  }
}
