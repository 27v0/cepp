package com.cepp.app.ui

import android.graphics.Matrix
import android.graphics.SurfaceTexture
import android.media.MediaPlayer
import android.view.Surface
import android.view.TextureView
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView

/** A bundled clip as a moving photo: silent, looping, centre-cropped. */
@Composable
fun LoopingVideo(asset: String, modifier: Modifier) {
    AndroidView(
        factory = { context ->
            TextureView(context).apply {
                isOpaque = false
                surfaceTextureListener = object : TextureView.SurfaceTextureListener {
                    var player: MediaPlayer? = null

                    override fun onSurfaceTextureAvailable(texture: SurfaceTexture, width: Int, height: Int) {
                        player = MediaPlayer().apply {
                            // a broken or missing clip leaves the photo showing
                            runCatching {
                                context.assets.openFd(asset).use { setDataSource(it.fileDescriptor, it.startOffset, it.length) }
                                setSurface(Surface(texture))
                                setVolume(0f, 0f)
                                isLooping = true
                                setOnVideoSizeChangedListener { _, w, h ->
                                    if (w > 0 && h > 0) {
                                        val fill = maxOf(width.toFloat() / w, height.toFloat() / h)
                                        setTransform(Matrix().apply { setScale(w * fill / width, h * fill / height, width / 2f, height / 2f) })
                                    }
                                }
                                setOnPreparedListener { it.start() }
                                prepareAsync()
                            }
                        }
                    }

                    override fun onSurfaceTextureSizeChanged(texture: SurfaceTexture, width: Int, height: Int) {}
                    override fun onSurfaceTextureUpdated(texture: SurfaceTexture) {}
                    override fun onSurfaceTextureDestroyed(texture: SurfaceTexture): Boolean {
                        player?.release()
                        player = null
                        return true
                    }
                }
            }
        },
        modifier = modifier,
    )
}
