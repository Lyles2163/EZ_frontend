<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch, type CSSProperties } from 'vue';
import { Renderer, Program, Mesh, Triangle, Color } from 'ogl';

export type ButtonSize = 'sm' | 'md' | 'lg';

interface SpecularButtonProps {
  size?: ButtonSize;
  radius?: number;
  tint?: string;
  tintOpacity?: number;
  blur?: number;
  textColor?: string;
  lineColor?: string;
  baseColor?: string;
  backgroundColor?: string;
  intensity?: number;
  shineSize?: number;
  shineFade?: number;
  thickness?: number;
  speed?: number;
  followMouse?: boolean;
  proximity?: number;
  autoAnimate?: boolean;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
}

const PAD = 20;

const SIZES: Record<ButtonSize, string> = {
  sm: 'text-[0.85rem] px-[22px] py-[10px]',
  md: 'text-[1rem] px-[30px] py-[14px]',
  lg: 'text-[1.15rem] px-10 py-[18px]'
};

const VERT = `#version 300 es
in vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const FRAG = `#version 300 es
precision highp float;

uniform vec2 uCenter;
uniform vec2 uHalfSize;
uniform float uRadius;
uniform float uAngle;
uniform float uPx;
uniform vec3 uLineColor;
uniform vec3 uBaseColor;
uniform float uIntensity;
uniform float uShineSize;
uniform float uShineFade;
uniform float uThickness;
uniform float uBaseWidth;

out vec4 fragColor;

float sdRoundedRect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float shapeSDF(vec2 p) { return sdRoundedRect(p, uHalfSize, uRadius); }

float gaussianLine(float d, float sigma) {
  float x = d / (sigma + 1e-6);
  float k = mix(1.0, 1.6, smoothstep(0.0, 1.5, x));
  return exp(-k * x * x);
}

void main() {
  vec2 p = gl_FragCoord.xy - uCenter;
  float d = shapeSDF(p);
  vec2 L = vec2(cos(uAngle), sin(uAngle));

  // Dark base stroke hugging the edge for a sense of thickness
  float base = (1.0 - smoothstep(0.0, uBaseWidth, abs(d))) * 0.45;

  // Symmetric specular: the edges facing toward/away from the light both
  // catch a streak. The angular window (size + fade) is measured with an
  // elliptical normal so it varies continuously along straight edges.
  vec2 nEll = normalize(p / (uHalfSize * uHalfSize) + 1e-6);
  float phi = acos(clamp(abs(dot(nEll, L)), 0.0, 1.0));
  float rim = 1.0 - smoothstep(uShineSize - uShineFade, uShineSize + uShineFade + 1e-4, phi);
  float line = gaussianLine(d, uThickness);
  float edgeClamp = 1.0 - smoothstep(0.5 * uPx, 3.0 * uPx, abs(d));
  float hi = line * rim * edgeClamp * uIntensity;

  vec3 col = uBaseColor * base + uLineColor * hi;
  float a = clamp(base + hi, 0.0, 1.0);
  fragColor = vec4(col, a);
}
`;

const props = withDefaults(defineProps<SpecularButtonProps>(), {
  size: 'lg',
  radius: 18,
  tint: '#ffffff',
  tintOpacity: 0,
  blur: 0,
  textColor: '#f5f5f5',
  lineColor: '#ffffff',
  baseColor: '#525252',
  intensity: 1,
  shineSize: 10,
  shineFade: 40,
  thickness: 1,
  speed: 0.35,
  followMouse: true,
  proximity: 250,
  autoAnimate: false,
  disabled: false,
  type: 'button'
});

const btnRef = ref<HTMLButtonElement | null>(null);
const fxRef = ref<HTMLSpanElement | null>(null);

const sizeClass = computed(() => SIZES[props.size] || SIZES.md);

const buttonStyle = computed<CSSProperties>(
    () =>
        ({
          '--sb-radius': `${props.radius}px`,
          '--sb-tint': props.tint,
          '--sb-tint-opacity': props.tintOpacity,
          '--sb-blur': `${props.blur}px`,
          '--sb-text-color': props.textColor
        }) as CSSProperties
);

onMounted(() => {
  const btn = btnRef.value;
  const fx = fxRef.value;
  if (!btn || !fx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const renderer = new Renderer({ alpha: true, premultipliedAlpha: true, antialias: true, dpr });
  const gl = renderer.gl;
  gl.clearColor(0, 0, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const geometry = new Triangle(gl);
  if (geometry.attributes.uv) delete geometry.attributes.uv;

  const lineRgb: [number, number, number] = [1, 1, 1];
  const baseRgb: [number, number, number] = [0.32, 0.32, 0.32];
  const centerVec: [number, number] = [0, 0];
  const halfSizeVec: [number, number] = [1, 1];

  const program = new Program(gl, {
    vertex: VERT,
    fragment: FRAG,
    uniforms: {
      uCenter: { value: centerVec },
      uHalfSize: { value: halfSizeVec },
      uRadius: { value: 0 },
      uAngle: { value: 2.4 },
      uPx: { value: dpr },
      uLineColor: { value: lineRgb },
      uBaseColor: { value: baseRgb },
      uIntensity: { value: 1 },
      uShineSize: { value: 0.17 },
      uShineFade: { value: 0.7 },
      uThickness: { value: 1 },
      uBaseWidth: { value: dpr }
    }
  });

  const mesh = new Mesh(gl, { geometry, program });
  fx.appendChild(gl.canvas);

  const sizeRef = { w: 1, h: 1 };
  let cachedRect: DOMRect | null = null;
  let rectDirty = true;
  let visible = true;
  let pageVisible = typeof document === 'undefined' ? true : !document.hidden;
  let minimalPaused =
    typeof document !== 'undefined' && document.documentElement.getAttribute('data-minimal') === '1';
  let raf = 0;

  let angle = 2.4;
  let idleAngle = 2.4;
  let bright = 0;
  let last = performance.now();

  const lineC = new Color();
  const baseC = new Color();
  let lastLineColor = '';
  let lastBaseColor = '';

  const markRectDirty = () => {
    rectDirty = true;
  };

  let pointerAngle: number | null = null;
  let proximityT = 0;

  const stopLoop = () => {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };

  const syncColorsAndRender = () => {
    if (props.lineColor !== lastLineColor) {
      lastLineColor = props.lineColor;
      lineC.set(props.lineColor);
      lineRgb[0] = lineC.r;
      lineRgb[1] = lineC.g;
      lineRgb[2] = lineC.b;
    }
    if (props.baseColor !== lastBaseColor) {
      lastBaseColor = props.baseColor;
      baseC.set(props.baseColor);
      baseRgb[0] = baseC.r;
      baseRgb[1] = baseC.g;
      baseRgb[2] = baseC.b;
    }
    program.uniforms.uAngle.value = angle;
    program.uniforms.uRadius.value = Math.min(props.radius, Math.min(sizeRef.w, sizeRef.h) / 2) * dpr;
    program.uniforms.uIntensity.value = props.intensity * bright;
    program.uniforms.uShineSize.value = (props.shineSize * Math.PI) / 180;
    program.uniforms.uShineFade.value = (props.shineFade * Math.PI) / 180;
    program.uniforms.uThickness.value = props.thickness * dpr;
    renderer.render({ scene: mesh });
  };

  const update = (now: number) => {
    raf = 0;
    if (!visible || !pageVisible || minimalPaused) return;

    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    idleAngle += props.speed * dt;
    const steer = props.followMouse && pointerAngle != null && (!props.autoAnimate || proximityT > 0);
    const target = steer ? pointerAngle! : idleAngle;
    const diff = ((target - angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    angle += diff * (1 - Math.exp(-dt * 7));

    // Shine fades in with pointer proximity unless autoAnimate keeps it on
    const brightTarget = props.autoAnimate ? 1 : proximityT;
    bright += (brightTarget - bright) * (1 - Math.exp(-dt * 8));

    syncColorsAndRender();

    const active =
      props.autoAnimate ||
      proximityT > 0.001 ||
      bright > 0.002 ||
      Math.abs(brightTarget - bright) > 0.002 ||
      (steer && Math.abs(diff) > 0.003);
    if (active && visible && pageVisible && !minimalPaused) {
      raf = requestAnimationFrame(update);
    }
  };

  const wake = () => {
    if (!visible || !pageVisible || minimalPaused || raf) return;
    last = performance.now();
    raf = requestAnimationFrame(update);
  };

  const resize = () => {
    // Fractional size + explicit center keep the SDF pinned to the exact
    // CSS border, instead of drifting up to a pixel from offsetWidth rounding.
    const rect = btn.getBoundingClientRect();
    cachedRect = rect;
    rectDirty = false;
    const w = rect.width;
    const h = rect.height;
    sizeRef.w = w;
    sizeRef.h = h;
    renderer.setSize(w + PAD * 2, h + PAD * 2);
    centerVec[0] = (PAD + w / 2) * dpr;
    centerVec[1] = (PAD + h / 2) * dpr;
    halfSizeVec[0] = (w / 2) * dpr;
    halfSizeVec[1] = (h / 2) * dpr;
    syncColorsAndRender();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(btn);
  resize();

  // Light angle steers toward the pointer (anywhere on the page) and falls
  // back to a slow sweep when the pointer hasn't moved yet.
  const onPointerMove = (e: PointerEvent) => {
    if (!visible || !pageVisible || minimalPaused || !props.followMouse) return;
    if (rectDirty || !cachedRect) {
      cachedRect = btn.getBoundingClientRect();
      rectDirty = false;
    }
    const rect = cachedRect;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = Math.max(rect.left - e.clientX, 0, e.clientX - rect.right);
    const dy = Math.max(rect.top - e.clientY, 0, e.clientY - rect.bottom);
    const dist = Math.hypot(dx, dy);
    if (dist > props.proximity && proximityT === 0) return;
    // Over the button itself the light settles on the diagonal (framing the
    // corners) and gently sways with the cursor position within the button.
    if (dist === 0 && rect.width > 0 && rect.height > 0) {
      const nx = (e.clientX - cx) / (rect.width / 2);
      const ny = (cy - e.clientY) / (rect.height / 2);
      pointerAngle = Math.atan2(2 / rect.height, -2 / rect.width) + nx * 0.3 + ny * 0.15;
    } else {
      pointerAngle = Math.atan2(cy - e.clientY, e.clientX - cx);
    }
    const t = Math.max(0, 1 - dist / Math.max(props.proximity, 1));
    proximityT = t * t * (3 - 2 * t);
    wake();
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('scroll', markRectDirty, { passive: true, capture: true });
  window.addEventListener('resize', markRectDirty, { passive: true });

  const onVisibilityChange = () => {
    pageVisible = !document.hidden;
    if (pageVisible && visible) wake();
    else stopLoop();
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  let io: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    io = new IntersectionObserver(
      ([entry]) => {
        const nextVisible = Boolean(entry?.isIntersecting);
        if (nextVisible === visible) return;
        visible = nextVisible;
        if (visible) {
          rectDirty = true;
          wake();
        } else {
          stopLoop();
        }
      },
      { rootMargin: '80px 0px' },
    );
    io.observe(btn);
  }

  let minimalObserver: MutationObserver | null = null;
  if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
    minimalObserver = new MutationObserver(() => {
      const nextPaused = document.documentElement.getAttribute('data-minimal') === '1';
      if (nextPaused === minimalPaused) return;
      minimalPaused = nextPaused;
      if (minimalPaused) {
        stopLoop();
      } else if (visible && pageVisible) {
        rectDirty = true;
        resize();
        wake();
      }
    });
    minimalObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-minimal'],
    });
  }

  const stopWatch = watch(
    () => [props.lineColor, props.baseColor, props.intensity, props.autoAnimate, props.radius, props.thickness],
    () => {
      if (visible && pageVisible && !minimalPaused) {
        syncColorsAndRender();
        wake();
      }
    },
  );

  wake();

  onUnmounted(() => {
    stopLoop();
    stopWatch();
    minimalObserver?.disconnect();
    io?.disconnect();
    ro.disconnect();
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('scroll', markRectDirty, true);
    window.removeEventListener('resize', markRectDirty);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    if (gl.canvas.parentNode === fx) fx.removeChild(gl.canvas);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  });
});
</script>

<template>
  <button
      ref="btnRef"
      :type="type"
      :disabled="disabled"
      :class="[
      'specular-btn relative m-0 inline-flex cursor-pointer items-center justify-center border-none font-medium leading-none tracking-[0.01em] outline-none transition-transform duration-150 active:scale-[0.97] disabled:cursor-default disabled:opacity-55 disabled:active:scale-100 text-(--sb-text-color) rounded-(--sb-radius) [background:color-mix(in_srgb,var(--sb-tint)_calc(var(--sb-tint-opacity)*100%),transparent)] [backdrop-filter:blur(var(--sb-blur))] shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_8px_24px_rgba(0,0,0,0.25)] focus-visible:outline-2 focus-visible:outline-offset-[3px]',
      sizeClass
    ]"
      :style="buttonStyle"
  >
    <span
        ref="fxRef"
        aria-hidden="true"
        class="specular-btn-fx [&_canvas]:block z-1 absolute -inset-5 [&_canvas]:w-full [&_canvas]:h-full pointer-events-none"
    />
    <span class="z-2 relative"><slot>Get Started</slot></span>
  </button>
</template>
