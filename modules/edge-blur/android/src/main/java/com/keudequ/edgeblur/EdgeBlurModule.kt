package com.keudequ.edgeblur

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class EdgeBlurModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("EdgeBlur")

    View(EdgeBlurView::class) {
      // Tinggi area blur dari bawah, dalam dp. 0 = tanpa blur.
      Prop("edge") { view: EdgeBlurView, edge: Float ->
        view.setEdge(edge)
      }
    }
  }
}
