// src/components/background/aeroShardsWebglFallback.ts
/**
 * AeroShards WebGL2 (#version 300 es) 1:1 原版着色器移植渲染器。
 *
 * 与 AeroShards.vue 中的 WebGPU (vgpu) 4-Pass 管线完全等价：
 *   Pass 1: SHARD_SHADER       — 实例化 3D 折叠菱面碎片、贝塞尔路径、stream/vortex/ribbon、
 *                                鼠标流体场、按住聚拢、4 路点击涟漪、柔光箱高光 + ACES 色调映射 + 预乘混合
 *   Pass 2: BLOOM_SHADER       — 1/4 分辨率能量阈值预滤波（兼容暗色加法辉光与亮色半透明晕染）
 *   Pass 3: BLOOM_BLUR_SHADER  — 水平 + 垂直分离式 9-tap 高斯模糊
 *   Pass 4: FINISH_SHADER      — 全屏径向 RGB 色散 + Bloom 合成 + 60fps 胶片噪点
 *
 * 用于非安全上下文（如 http://公网IP:端口，浏览器屏蔽 navigator.gpu）或不支持 WebGPU 的浏览器，
 * 确保视觉效果、动画节奏与交互手感和本地 WebGPU 完全一致。
 */

export type FallbackColor = [number, number, number, number]

export interface FallbackAeroSettings {
  background: FallbackColor
  shard: FallbackColor
  highlight: FallbackColor
  accent: FallbackColor
  composition: number
  flow: number
  rippleIntensity: number
  holdToGather: boolean
  effect: number
  material: number
  detailCount: number
  shardSize: number
  scale: number
  stretch: number
  speed: number
  spin: number
  turbulence: number
  spread: number
  depth: number
  roughness: number
  brightness: number
  glow: number
  edgeSoftness: number
  bloom: number
  grain: number
  chromaticAberration: number
  exposure: number
  lightSurface: number
  transitionDuration: number
  interaction: number
  interactionRadius: number
  interactionStrength: number
  paused: boolean
  signature: string
}

export interface FallbackPointerState {
  raw: [number, number]
  position: [number, number]
  velocity: [number, number]
  active: number
  presence: number
  presenceVelocity: number
  initialized: boolean
}

export interface FallbackHoldState {
  pointerId: number | null
  elapsed: number
  amount: number
  phase: number
}

export interface FallbackRippleState {
  origin: [number, number]
  age: number
  strength: number
}

export interface WebglFallbackController {
  wake: () => void
  setVisible: (visible: boolean) => void
  resize: () => void
  dispose: () => void
}

const RIPPLE_SPEED = 4.2
const RIPPLE_TAIL = 1.8

const INTERACTIONS = { none: 0, repel: 1, attract: 2 } as const

const QUALITY_PRESETS = {
  low: { count: 1900, dpr: 1.5, supersamplePixels: 3000000 },
  medium: { count: 3200, dpr: 2, supersamplePixels: 6000000 },
  high: { count: 4600, dpr: 2, supersamplePixels: 8000000 },
} as const

const SHARD_VS = `#version 300 es
precision highp float;
precision highp int;

uniform vec4 uViewport;
uniform vec4 uShape;
uniform vec4 uEffects;
uniform vec4 uComposition;
uniform vec4 uTransport;
uniform vec4 uFormation;
uniform vec4 uGather;
uniform vec4 uPointer;
uniform vec4 uShock;
uniform vec4 uShockB;
uniform vec4 uShockC;
uniform vec4 uShockD;
uniform vec4 uMaterial;
uniform vec4 uLight;
uniform vec4 uEnvironment;
uniform vec4 uBaseColor;
uniform vec4 uHighlightColor;
uniform vec4 uAccentColor;

flat out vec4 vBaseAlpha;
flat out vec3 vCreaseColor;
out vec2 vLocalCoord;

struct PathSample {
  vec3 position;
  vec3 tangent;
  float phase;
};

const float SIDE_LOOKUP[32] = float[32](
  0.000000, 0.052475, 0.097829, 0.135121, 0.166845, 0.195164, 0.221458, 0.246639,
  0.271368, 0.296184, 0.321577, 0.348019, 0.375973, 0.405832, 0.437746, 0.471327,
  0.505474, 0.538781, 0.570323, 0.599945, 0.628000, 0.655048, 0.681734, 0.708795,
  0.737169, 0.768244, 0.804295, 0.848010, 0.894805, 0.935083, 0.969270, 1.000000
);

const float FULL_LOOKUP[32] = float[32](
  0.000000, 0.028092, 0.055939, 0.083892, 0.112291, 0.141449, 0.171637, 0.203033,
  0.235650, 0.269282, 0.303537, 0.337982, 0.372308, 0.406392, 0.440263, 0.474026,
  0.507794, 0.541636, 0.575553, 0.609470, 0.643257, 0.676761, 0.709855, 0.742465,
  0.774594, 0.806319, 0.837790, 0.869218, 0.900862, 0.933020, 0.965991, 1.000000
);

const float CENTER_LOOKUP[32] = float[32](
  0.000000, 0.028692, 0.059794, 0.096620, 0.140315, 0.179839, 0.212476, 0.241834,
  0.270282, 0.299332, 0.329968, 0.362347, 0.395341, 0.427241, 0.457283, 0.485900,
  0.514192, 0.543773, 0.577230, 0.618093, 0.661144, 0.696770, 0.727388, 0.756064,
  0.784657, 0.814415, 0.845979, 0.878880, 0.911508, 0.942489, 0.971712, 1.000000
);

const float MOBILE_LOOKUP[32] = float[32](
  0.000000, 0.028885, 0.057970, 0.087431, 0.117400, 0.147935, 0.179017, 0.210560,
  0.242467, 0.274689, 0.307272, 0.340367, 0.374193, 0.408970, 0.444794, 0.481483,
  0.518517, 0.555206, 0.591030, 0.625807, 0.659633, 0.692728, 0.725311, 0.757533,
  0.789440, 0.820983, 0.852065, 0.882600, 0.912569, 0.942030, 0.971115, 1.000000
);

const vec3 SHARD_VERTICES[6] = vec3[6](
  vec3(0.0, 1.0, 0.34),
  vec3(-0.72, 0.0, 0.0),
  vec3(0.0, -1.0, 0.34),
  vec3(0.0, 1.0, 0.34),
  vec3(0.0, -1.0, 0.34),
  vec3(0.72, 0.0, 0.0)
);

uint hashU32(uint value) {
  uint state = value * 747796405u + 2891336453u;
  uint word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
  return (word >> 22u) ^ word;
}

float unitFloat(uint value) {
  return float(hashU32(value)) * (1.0 / 4294967296.0);
}

vec3 safeNormalize(vec3 value) {
  return value / max(length(value), 0.0001);
}

vec2 safeNormalize2(vec2 value) {
  return value / max(length(value), 0.0001);
}

float cubic(float p0, float p1, float p2, float p3, float t) {
  float oneMinusT = 1.0 - t;
  return oneMinusT * oneMinusT * oneMinusT * p0
    + 3.0 * oneMinusT * oneMinusT * t * p1
    + 3.0 * oneMinusT * t * t * p2
    + t * t * t * p3;
}

float cubicDerivative(float p0, float p1, float p2, float p3, float t) {
  float oneMinusT = 1.0 - t;
  return 3.0 * oneMinusT * oneMinusT * (p1 - p0)
    + 6.0 * oneMinusT * t * (p2 - p1)
    + 3.0 * t * t * (p3 - p2);
}

float sideArc(float phase) {
  float scaled = clamp(phase, 0.0, 0.999999) * 31.0;
  int idx = min(int(floor(scaled)), 30);
  return mix(SIDE_LOOKUP[idx], SIDE_LOOKUP[idx + 1], fract(scaled));
}

float fullArc(float phase) {
  float scaled = clamp(phase, 0.0, 0.999999) * 31.0;
  int idx = min(int(floor(scaled)), 30);
  return mix(FULL_LOOKUP[idx], FULL_LOOKUP[idx + 1], fract(scaled));
}

float centerArc(float phase) {
  float scaled = clamp(phase, 0.0, 0.999999) * 31.0;
  int idx = min(int(floor(scaled)), 30);
  return mix(CENTER_LOOKUP[idx], CENTER_LOOKUP[idx + 1], fract(scaled));
}

float mobileArc(float phase) {
  float scaled = clamp(phase, 0.0, 0.999999) * 31.0;
  int idx = min(int(floor(scaled)), 30);
  return mix(MOBILE_LOOKUP[idx], MOBILE_LOOKUP[idx + 1], fract(scaled));
}

PathSample sidePath(float seedPhase, float distance, float aspect, float mirror) {
  float pi = 3.14159265359;
  float pathLength = 2.65 + 0.61 * aspect + 0.09 * aspect * aspect;
  float phase = fract(seedPhase + distance / pathLength);
  float t = sideArc(phase);
  float x = cubic(1.24, 1.02, -0.28, 0.12, t) + sin(t * pi * 4.0 + 0.34) * 0.055;
  float y = cubic(1.38, 0.72, -0.56, -1.38, t) + sin(t * pi * 2.0 - 0.6) * 0.04;
  float z = sin(t * pi * 3.0) * 0.18;
  vec3 derivative = vec3(
    mirror * aspect * (
      cubicDerivative(1.24, 1.02, -0.28, 0.12, t)
        + cos(t * pi * 4.0 + 0.34) * pi * 4.0 * 0.055
    ),
    cubicDerivative(1.38, 0.72, -0.56, -1.38, t)
      + cos(t * pi * 2.0 - 0.6) * pi * 2.0 * 0.04,
    cos(t * pi * 3.0) * pi * 3.0 * 0.18
  );
  PathSample s;
  s.position = vec3(mirror * aspect * x, y, z);
  s.tangent = safeNormalize(derivative);
  s.phase = phase;
  return s;
}

PathSample centerPath(float seedPhase, float distance, float aspect) {
  float pi = 3.14159265359;
  float pathLength = 2.3 + 2.0 * aspect + 0.35 * aspect * aspect;
  float phase = fract(seedPhase + distance / pathLength);
  float t = centerArc(phase);
  float angle = mix(-0.25 * pi, 1.75 * pi, t);
  float angleDerivative = 2.0 * pi;
  float radius = 0.72 + sin(t * pi * 4.0) * 0.12;
  float radiusDerivative = cos(t * pi * 4.0) * pi * 4.0 * 0.12;
  vec3 derivative = vec3(
    aspect * (-sin(angle) * angleDerivative * radius + cos(angle) * radiusDerivative),
    cos(angle) * angleDerivative * radius + sin(angle) * radiusDerivative,
    cos(t * pi * 2.0) * pi * 2.0 * 0.16
  );
  PathSample s;
  s.position = vec3(cos(angle) * radius * aspect, sin(angle) * radius, sin(t * pi * 2.0) * 0.16);
  s.tangent = safeNormalize(derivative);
  s.phase = phase;
  return s;
}

PathSample fullPath(float seedPhase, float distance, float aspect) {
  float pi = 3.14159265359;
  float pathWidth = 2.44 * aspect;
  float pathLength = sqrt(pathWidth * pathWidth + 5.0);
  float phase = fract(seedPhase + distance / pathLength);
  float t = fullArc(phase);
  vec3 derivative = vec3(
    aspect * 2.44,
    cos((t * 1.72 - 0.2) * pi) * 1.72 * pi * 0.54 + cos(t * pi * 3.0) * pi * 3.0 * 0.12,
    -sin(t * pi * 2.0 - 0.7) * pi * 2.0 * 0.22
  );
  PathSample s;
  s.position = vec3(
    mix(-aspect * 1.22, aspect * 1.22, t),
    sin((t * 1.72 - 0.2) * pi) * 0.54 + sin(t * pi * 3.0) * 0.12,
    cos(t * pi * 2.0 - 0.7) * 0.22
  );
  s.tangent = safeNormalize(derivative);
  s.phase = phase;
  return s;
}

PathSample mobilePath(float seedPhase, float distance, float aspect) {
  float pi = 3.14159265359;
  float pathWidth = 2.56 * aspect;
  float pathLength = sqrt(pathWidth * pathWidth + 1.0);
  float phase = fract(seedPhase + distance / pathLength);
  float t = mobileArc(phase);
  vec3 derivative = vec3(
    aspect * 2.56,
    cos(t * pi) * pi * 0.28 + cos(t * pi * 3.0) * pi * 3.0 * 0.06,
    -sin(t * pi * 2.0) * pi * 2.0 * 0.16
  );
  PathSample s;
  s.position = vec3(
    mix(-aspect * 1.28, aspect * 1.28, t),
    -0.86 + sin(t * pi) * 0.28 + sin(t * pi * 3.0) * 0.06,
    cos(t * pi * 2.0) * 0.16
  );
  s.tangent = safeNormalize(derivative);
  s.phase = phase;
  return s;
}

PathSample weightedPath(float seedPhase, float phaseOffset, float aspect, vec4 weights) {
  float phase = fract(seedPhase + phaseOffset);
  PathSample result;
  result.position = vec3(0.0);
  result.tangent = vec3(0.0);
  result.phase = phase;

  if (aspect < 0.82) {
    float compactWeight = weights.x + weights.y + weights.z;
    if (compactWeight > 0.0001) {
      PathSample compact = mobilePath(phase, 0.0, aspect);
      result.position += compact.position * compactWeight;
      result.tangent += compact.tangent * compactWeight;
    }
    if (weights.w > 0.0001) {
      PathSample wide = fullPath(phase, 0.0, aspect);
      result.position += wide.position * weights.w;
      result.tangent += wide.tangent * weights.w;
    }
  } else {
    if (weights.x > 0.0001) {
      PathSample right = sidePath(phase, 0.0, aspect, 1.0);
      result.position += right.position * weights.x;
      result.tangent += right.tangent * weights.x;
    }
    if (weights.y > 0.0001) {
      PathSample left = sidePath(phase, 0.0, aspect, -1.0);
      result.position += left.position * weights.y;
      result.tangent += left.tangent * weights.y;
    }
    if (weights.z > 0.0001) {
      PathSample center = centerPath(phase, 0.0, aspect);
      result.position += center.position * weights.z;
      result.tangent += center.tangent * weights.z;
    }
    if (weights.w > 0.0001) {
      PathSample wide = fullPath(phase, 0.0, aspect);
      result.position += wide.position * weights.w;
      result.tangent += wide.tangent * weights.w;
    }
  }

  result.tangent = safeNormalize(result.tangent + vec3(0.0001, 0.0, 0.0));
  return result;
}

vec2 pointerField(vec2 delta, float radius, vec2 flow, float depth) {
  vec2 offset = delta / max(radius, 0.001);
  float along = dot(offset, flow);
  float across = dot(offset, vec2(-flow.y, flow.x));
  float alongSquared = along * along;
  float layer = depth * inversesqrt(1.0 + depth * depth);
  float bend = (0.22 * alongSquared + 0.12 * layer * along) / (1.0 + alongSquared);
  float curvedAcross = (across + bend) / (1.0 + layer * 0.18);
  float falloff = exp(-0.28 * alongSquared - 1.2 * curvedAcross * curvedAcross);
  return offset * falloff;
}

float rippleWave(float age) {
  if (age <= 0.0 || age >= ${RIPPLE_TAIL.toFixed(2)}) { return 0.0; }
  float attack = smoothstep(0.0, 0.14, age);
  float release = 1.0 - smoothstep(1.4, ${RIPPLE_TAIL.toFixed(2)}, age);
  return sin(age * 10.0) * exp(-age * 3.2) * attack * release;
}

vec4 rippleDisplacement(vec3 position, vec4 pulse) {
  if (pulse.w <= 0.0001) { return vec4(0.0); }
  float perspective = 1.0 / max(0.62, 1.0 - position.z * 0.34);
  vec2 delta = (position.xy * perspective - pulse.xy) * uViewport.z;
  float distance = sqrt(dot(delta, delta) + 0.0016) - 0.04;
  float wave = rippleWave(pulse.z - distance / ${RIPPLE_SPEED.toFixed(2)}) * pulse.w;
  vec2 radial = delta / (distance + 0.12);
  return vec4(radial * wave * 0.28, wave * 0.12, abs(wave));
}

float softbox(vec3 direction, vec2 center, vec2 size) {
  vec2 q = abs((direction.xy - center) / size);
  vec2 q2 = q * q;
  vec2 q4 = q2 * q2;
  return exp(-(q4.x + q4.y));
}

vec3 aces(vec3 color) {
  float a = 2.51;
  float b = 0.03;
  float c = 2.43;
  float d = 0.59;
  float e = 0.14;
  return clamp((color * (a * color + b)) / (color * (c * color + d) + e), vec3(0.0), vec3(1.0));
}

void main() {
  uint vertexIndex = uint(gl_VertexID);
  uint instanceIndex = uint(gl_InstanceID);

  float seedPhase = unitFloat(instanceIndex * 1664525u + 1013904223u);
  float seedLane = unitFloat(instanceIndex * 2246822519u + 3266489917u);
  float seedDepth = unitFloat(instanceIndex * 668265263u + 374761393u);
  float seedScale = unitFloat(instanceIndex * 1597334677u + 3812015801u);
  float aspect = uViewport.x;
  PathSample path = weightedPath(seedPhase, uTransport.x, aspect, uComposition);
  vec3 direction = path.tangent;
  vec2 planarNormal = safeNormalize2(vec2(-direction.y, direction.x));

  float signedLane = seedLane * 2.0 - 1.0;
  float lane = sign(signedLane) * pow(abs(signedLane), 0.72);
  float widthProfile = 0.46 + pow(max(sin(path.phase * 3.14159265359), 0.0), 0.72) * 0.54;
  float looseSeed = unitFloat(instanceIndex * 3266489917u + 668265263u);
  float loose = smoothstep(0.92, 1.0, looseSeed);
  float flowWave = sin(path.phase * 37.6991118431 + seedDepth * 12.0);
  float laneWidth = (lane * 0.56 + flowWave * 0.055 * uShape.z) * uShape.x
    * widthProfile * (1.0 + loose * 0.72);
  float depthLane = (seedDepth * 2.0 - 1.0) * uShape.y
    + cos(path.phase * 31.4159265359 + seedLane * 8.0) * 0.06 * uShape.z;
  vec3 renderPosition = path.position + vec3(planarNormal * laneWidth, depthLane);

  if (uFormation.y + uFormation.z > 0.00001) {
    vec2 center = vec2((uComposition.x - uComposition.y) * aspect * 0.56, 0.0);
    vec3 formedPosition = renderPosition * uFormation.x;
    vec3 formedDirection = direction * uFormation.x;
    if (uFormation.y > 0.00001) {
      float radius = 0.16 + sqrt(seedLane) * 0.74 * (0.45 + uShape.x * 0.55);
      float angle = seedPhase * 6.28318530718 + uViewport.w / radius;
      vec2 radial = vec2(cos(angle), sin(angle));
      vec3 position = vec3(center + radial * radius, (seedDepth - 0.5) * uShape.y * 0.65 + radial.y * 0.2);
      formedPosition += position * uFormation.y;
      formedDirection += safeNormalize(vec3(-radial.y, radial.x, radial.x * 0.2)) * uFormation.y;
    }
    if (uFormation.z > 0.00001) {
      float phase = fract(seedPhase + uViewport.w / (aspect * 3.0 + 2.0));
      float angle = phase * 6.28318530718;
      float ribbonWidth = (seedLane - 0.5) * 0.54 * uShape.x;
      vec3 position = vec3(
        mix(-aspect * 1.35, aspect * 1.35, phase) + center.x * 0.5,
        sin(angle) * 0.42 + cos(angle * 2.0) * ribbonWidth,
        (cos(angle) * 0.35 + sin(angle * 2.0) * ribbonWidth + (seedDepth - 0.5) * 0.12) * uShape.y
      );
      vec3 tangent = safeNormalize(vec3(aspect * 2.7, cos(angle) * 2.638938, -sin(angle) * 2.199115 * uShape.y));
      formedPosition += position * uFormation.z;
      formedDirection += tangent * uFormation.z;
    }
    renderPosition = formedPosition;
    direction = safeNormalize(formedDirection + vec3(0.0, 0.0, 0.02 * uFormation.x * (1.0 - uFormation.x)));
    planarNormal = safeNormalize2(vec2(-direction.y, direction.x));
  }

  if (abs(uPointer.w) > 0.0001) {
    vec2 field = pointerField(
      uPointer.xy - renderPosition.xy,
      uPointer.z,
      vec2(planarNormal.y, -planarNormal.x),
      renderPosition.z
    );
    vec2 lateral = field - direction.xy * dot(field, direction.xy);
    renderPosition += vec3(lateral * uPointer.w * 0.36, 0.0);
    direction = safeNormalize(vec3(direction.xy + lateral * uPointer.w * 0.65, direction.z));
  }

  if (uGather.z > 0.00001) {
    vec2 relative = (renderPosition.xy - uGather.xy) * uViewport.z;
    float reach = length(relative);
    float radius = sqrt(-2.0 * log(max(seedLane, 0.0001)));
    float angle = seedPhase * 6.28318530718 + uGather.w * (0.3 + seedDepth * 0.18);
    vec2 orbit = vec2(cos(angle), sin(angle));
    float layer = seedDepth * 6.28318530718;
    vec2 drift = vec2(sin(layer + uGather.w * 0.22), cos(layer * 1.7 - uGather.w * 0.18)) * 0.055;
    vec2 cloud = orbit * radius * vec2(0.2, 0.16) + drift;
    vec3 cluster = vec3(uGather.xy + cloud / uViewport.z, (seedDepth - 0.5) * 0.42);
    float amount = pow(uGather.z, 1.0 + seedDepth * 0.65 + min(reach, 4.0) * 0.12);
    vec3 curledDirection = safeNormalize(vec3(-orbit.y, orbit.x, sin(layer) * 0.35));
    renderPosition = mix(renderPosition, cluster, amount);
    direction = safeNormalize(mix(direction, curledDirection, amount));
  }

  float rippleLight = 0.0;
  if (uShock.w + uShockB.w + uShockC.w + uShockD.w > 0.0001) {
    vec4 displacement = rippleDisplacement(renderPosition, uShock)
      + rippleDisplacement(renderPosition, uShockB)
      + rippleDisplacement(renderPosition, uShockC)
      + rippleDisplacement(renderPosition, uShockD);
    rippleLight = min(displacement.w, 1.5);
    if (dot(displacement.xyz, displacement.xyz) > 0.0) {
      renderPosition += displacement.xyz;
      direction = safeNormalize(direction + displacement.xyz * 0.7);
    }
  }

  vec3 shapeLocal = SHARD_VERTICES[int(vertexIndex % 6u)];
  vec3 local = shapeLocal;
  local.x *= mix(0.72, 1.08, seedLane);
  local.y *= mix(0.82, 1.12, seedDepth);
  local.x += (seedDepth - 0.5) * (1.0 - abs(local.y)) * 0.16;

  vec3 side = cross(vec3(0.0, 0.0, 1.0), direction);
  float sideLengthSquared = dot(side, side);
  if (sideLengthSquared > 0.0001) {
    side *= inversesqrt(sideLengthSquared);
  } else {
    side = vec3(1.0, 0.0, 0.0);
  }
  vec3 facing = cross(direction, side);
  float rollDirection = mix(-1.5, 1.7, seedDepth);
  float roll = seedLane * 6.28318530718 + uViewport.w * rollDirection * uEffects.x * 2.4;
  float rollSin = sin(roll);
  float rollCos = cos(roll);
  vec3 bankedSide = side * rollCos + facing * rollSin;
  vec3 bankedFacing = facing * rollCos - side * rollSin;
  float depthScale = mix(0.56, 1.58, clamp(renderPosition.z * 0.62 + 0.5, 0.0, 1.0));
  float scaleShape = 0.46 + seedScale * 0.58 + pow(seedScale, 12.0) * 1.55;
  float size = uViewport.y * scaleShape * depthScale * (1.0 - uGather.z * 0.3);
  float width = size * 0.72;
  float lengthScale = size * 1.26 * uEffects.z;
  vec3 world = renderPosition
    + direction * local.y * lengthScale
    + bankedSide * local.x * width
    + bankedFacing * local.z * width;

  float perspective = 1.0 / max(0.62, 1.0 - world.z * 0.34);
  vec2 ndc = world.xy * uViewport.z / vec2(aspect, 1.0) * perspective;
  float depth = clamp(0.56 - world.z * 0.24, 0.03, 0.97);
  uint triangle = vertexIndex / 3u;

  // 对三个顶点统一写入面片光照，彻底规避 WebGPU first-vertex 与 OpenGL last-vertex 的 flat 引发顶点差异
  float facetSide = triangle == 1u ? 1.0 : -1.0;
  vec3 localNormal = vec3(facetSide * 0.394903, 0.0, 0.918723);
  vec3 normal = bankedSide * localNormal.x + bankedFacing * localNormal.z;
  vec3 viewDirection = normalize(vec3(-renderPosition.xy * 0.08, 1.0));
  vec2 pointerShift = vec2(uLight.w, uShape.w);
  vec3 keyDirection = uLight.xyz;
  vec3 halfDirection = normalize(keyDirection + viewDirection);
  float roughness = clamp(uMaterial.x, 0.04, 0.96);
  float materialKind = uMaterial.y;
  float glow = uMaterial.w;
  vec3 reflection = reflect(-viewDirection, normal);
  float broad = softbox(
    reflection,
    vec2(-0.34, 0.28) + pointerShift * 0.36,
    vec2(0.52, 0.22) + roughness * 0.3
  );
  float strip = softbox(
    reflection,
    vec2(0.48, -0.08) - pointerShift * 0.2,
    vec2(0.12, 0.72)
  );
  float diffuse = max(dot(normal, keyDirection), 0.0);
  float specularPower = mix(92.0, 9.0, roughness);
  float specular = pow(max(dot(normal, halfDirection), 0.0), specularPower);
  float fresnelBase = 1.0 - max(dot(normal, viewDirection), 0.0);
  float fresnelSquared = fresnelBase * fresnelBase;
  float fresnel = fresnelSquared * fresnelSquared;
  float facet = mix(0.76, 1.0, smoothstep(-0.08, 0.08, normal.x));
  float depthFog = smoothstep(-0.68, 0.58, renderPosition.z);
  vec3 depthTint = mix(uAccentColor.rgb * 0.52, uBaseColor.rgb, depthFog);
  vec3 color = depthTint * (0.1 + diffuse * 0.3) * facet;
  color += uHighlightColor.rgb * (broad * mix(0.3, 0.86, 1.0 - roughness)) * (1.0 + glow * 0.14);
  color += uAccentColor.rgb * strip * (0.12 + fresnel * 0.42);
  color += uHighlightColor.rgb * specular * mix(0.82, 1.0, seedDepth);
  color += mix(uBaseColor.rgb, uAccentColor.rgb, seedLane) * fresnel * (0.15 + glow * 0.16);
  color += uAccentColor.rgb * (broad * 0.045 + fresnel * 0.075) * glow;
  vec3 creaseColor = color + uHighlightColor.rgb * (0.08 + specular * 0.22);

  if (materialKind > 0.5 && materialKind < 1.5) {
    vec3 materialLight = uHighlightColor.rgb * (broad + specular) * 0.32;
    color = color * 1.1 + materialLight;
    creaseColor = creaseColor * 1.1 + materialLight;
  } else if (materialKind >= 1.5) {
    vec3 satinColor = uBaseColor.rgb * (0.46 + diffuse * 0.46);
    color = mix(color, satinColor, 0.56);
    creaseColor = mix(creaseColor, satinColor, 0.56);
  }

  vec3 fill = mix(uAccentColor.rgb, uBaseColor.rgb, depthFog)
    * (0.38 + diffuse * 0.12) * facet * uEnvironment.x;
  color += fill;
  creaseColor += fill;

  vec3 pulseColor = mix(uAccentColor.rgb, uHighlightColor.rgb, 0.18);
  color += pulseColor * rippleLight * (0.85 + fresnel * 0.45);
  creaseColor += pulseColor * rippleLight * 1.35;

  float fog = mix(0.42, 1.0, depthFog);
  float exposure = fog * uMaterial.z * uEffects.w;
  vec3 mapped = aces(color * exposure);
  vec3 mappedCrease = aces(creaseColor * exposure);
  float shardAlpha = mix(0.58, 0.97, depthFog);
  float seam = smoothstep(0.0, 0.035, path.phase) * (1.0 - smoothstep(0.965, 1.0, path.phase));
  shardAlpha *= mix(1.0, seam, uTransport.y * uFormation.x * (1.0 - uGather.z));

  gl_Position = vec4(ndc, depth * 2.0 - 1.0, 1.0);
  vBaseAlpha = vec4(mapped, shardAlpha);
  vCreaseColor = mappedCrease - mapped;
  vLocalCoord = shapeLocal.xy;
}
`

const SHARD_FS = `#version 300 es
precision highp float;

uniform vec4 uEffects;

flat in vec4 vBaseAlpha;
flat in vec3 vCreaseColor;
in vec2 vLocalCoord;

out vec4 outColor;

void main() {
  float crease = (1.0 - smoothstep(0.015, 0.11, abs(vLocalCoord.x)))
    * (1.0 - smoothstep(0.78, 1.0, abs(vLocalCoord.y)));
  float coverage = 1.0;
  if (uEffects.y > 0.001) {
    float diamondDistance = 1.0 - abs(vLocalCoord.y) - abs(vLocalCoord.x) / 0.72;
    float edgeWidth = max(fwidth(diamondDistance) * uEffects.y, 0.0001);
    coverage = smoothstep(0.0, edgeWidth, diamondDistance);
  }
  vec3 mapped = vBaseAlpha.rgb + vCreaseColor * crease;
  float coveredAlpha = vBaseAlpha.a * coverage;
  outColor = vec4(mapped * coveredAlpha, coveredAlpha);
}
`

const FULLSCREEN_VS = `#version 300 es
precision highp float;

out vec2 vUv;

const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2(3.0, -1.0),
  vec2(-1.0, 3.0)
);

void main() {
  vec2 pos = POS[gl_VertexID];
  gl_Position = vec4(pos, 0.0, 1.0);
  vUv = pos * 0.5 + 0.5;
}
`

const BLOOM_FS = `#version 300 es
precision highp float;

uniform sampler2D uSceneTexture;
uniform vec4 uBloomInfo;
uniform vec4 uFinishing;
uniform vec4 uBackground;
uniform vec4 uTint;

in vec2 vUv;
out vec4 outColor;

vec4 visibleResidual(vec2 uv) {
  vec3 scene = textureLod(uSceneTexture, uv, 0.0).rgb;
  vec3 residual = scene - uBackground.rgb;
  float energy = dot(abs(residual), vec3(0.2126, 0.7152, 0.0722));
  float threshold = uBloomInfo.z;
  float knee = uBloomInfo.w;
  float contribution = smoothstep(threshold - knee, threshold + knee, energy);
  float coverage = energy * contribution;
  return vec4(mix(residual * contribution, uTint.rgb * coverage, uFinishing.w), coverage);
}

void main() {
  vec2 offset = uBloomInfo.xy * 0.25;
  vec4 glow = visibleResidual(vUv + offset);
  glow += visibleResidual(vUv - offset);
  glow += visibleResidual(vUv + vec2(offset.x, -offset.y));
  glow += visibleResidual(vUv + vec2(-offset.x, offset.y));
  outColor = glow * 0.25;
}
`

const BLOOM_BLUR_FS = `#version 300 es
precision highp float;

uniform sampler2D uBloomTexture;
uniform vec4 uDirection;

in vec2 vUv;
out vec4 outColor;

void main() {
  vec2 nearOffset = uDirection.xy * 1.3846153846;
  vec2 farOffset = uDirection.xy * 3.2307692308;
  vec4 color = textureLod(uBloomTexture, vUv, 0.0) * 0.2270270270;
  color += textureLod(uBloomTexture, vUv + nearOffset, 0.0) * 0.3162162162;
  color += textureLod(uBloomTexture, vUv - nearOffset, 0.0) * 0.3162162162;
  color += textureLod(uBloomTexture, vUv + farOffset, 0.0) * 0.0702702703;
  color += textureLod(uBloomTexture, vUv - farOffset, 0.0) * 0.0702702703;
  outColor = color;
}
`

const FINISH_FS = `#version 300 es
precision highp float;

uniform sampler2D uSceneTexture;
uniform sampler2D uBloomTexture;
uniform vec4 uPostViewport;
uniform vec4 uFinishing;
uniform vec4 uBackground;
uniform vec4 uTemporal;

in vec2 vUv;
out vec4 outColor;

float hash12(vec2 value) {
  vec2 p = fract(value * vec2(0.1031, 0.1030));
  vec2 mixed = p + dot(p, p.yx + 33.33);
  return fract((mixed.x + mixed.y) * mixed.x);
}

void main() {
  vec3 background = uBackground.rgb;
  ivec2 texSize = textureSize(uSceneTexture, 0);
  ivec2 coord = clamp(ivec2(gl_FragCoord.xy), ivec2(0), texSize - ivec2(1));
  vec3 scene = texelFetch(uSceneTexture, coord, 0).rgb;

  if (uFinishing.z > 0.000001) {
    float aspect = uPostViewport.x / max(uPostViewport.y, 1.0);
    vec2 centered = (vUv - vec2(0.5)) * vec2(aspect, 1.0);
    float radius = clamp(length(centered) / 0.78, 0.0, 1.0);
    vec2 radialDirection = centered / max(length(centered), 0.0001);
    float minResolution = min(uPostViewport.x, uPostViewport.y);
    vec2 pixelOffset = radialDirection * (uFinishing.z * minResolution * radius * radius);
    vec2 uvOffset = pixelOffset * uPostViewport.zw;
    vec3 positive = textureLod(uSceneTexture, vUv + uvOffset, 0.0).rgb;
    vec3 negative = textureLod(uSceneTexture, vUv - uvOffset, 0.0).rgb;
    scene = vec3(positive.r, scene.g, negative.b);
  }

  vec3 foreground = scene - background;
  if (uFinishing.x > 0.0001) {
    vec4 bloom = textureLod(uBloomTexture, vUv, 0.0);
    float haloMask = 1.0 - smoothstep(0.04, 0.4, length(foreground));
    float haloOpacity = min(bloom.a * uFinishing.x * 1.8, 0.65) * haloMask;
    vec3 haloColor = bloom.rgb / max(bloom.a, 0.00001);
    vec3 lightForeground = mix(foreground, haloColor - background, haloOpacity);
    foreground = mix(foreground + bloom.rgb * uFinishing.x, lightForeground, uFinishing.w);
  }

  float signal = smoothstep(0.008, 0.18, length(foreground));
  if (uFinishing.y > 0.0001) {
    float grainSeed = floor(uTemporal.x * 60.0);
    float noise = hash12(floor(gl_FragCoord.xy) + vec2(grainSeed, grainSeed * 1.6180339)) - 0.5;
    foreground += vec3(noise * uFinishing.y * signal);
  }

  outColor = vec4(clamp(background + foreground, vec3(0.0), vec3(1.0)), 1.0);
}
`

interface RenderTarget {
  fbo: WebGLFramebuffer
  tex: WebGLTexture
  width: number
  height: number
  internalFormat: number
  type: number
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

function linkProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc)
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc)
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs)
    if (fs) gl.deleteShader(fs)
    return null
  }
  const program = gl.createProgram()
  if (!program) {
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    return null
  }
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return null
  }
  return program
}

function createTarget(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  internalFormat: number,
  type: number,
): RenderTarget | null {
  const tex = gl.createTexture()
  const fbo = gl.createFramebuffer()
  if (!tex || !fbo) {
    if (tex) gl.deleteTexture(tex)
    if (fbo) gl.deleteFramebuffer(fbo)
    return null
  }
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, width, height, 0, gl.RGBA, type, null)

  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.bindTexture(gl.TEXTURE_2D, null)

  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    gl.deleteFramebuffer(fbo)
    gl.deleteTexture(tex)
    return null
  }
  return { fbo, tex, width, height, internalFormat, type }
}

function resizeTarget(gl: WebGL2RenderingContext, rt: RenderTarget, width: number, height: number): void {
  const w = Math.max(1, width)
  const h = Math.max(1, height)
  if (rt.width === w && rt.height === h) return
  rt.width = w
  rt.height = h
  gl.bindTexture(gl.TEXTURE_2D, rt.tex)
  gl.texImage2D(gl.TEXTURE_2D, 0, rt.internalFormat, w, h, 0, gl.RGBA, rt.type, null)
  gl.bindTexture(gl.TEXTURE_2D, null)
}

function deleteTarget(gl: WebGL2RenderingContext, rt: RenderTarget | null): void {
  if (!rt) return
  gl.deleteFramebuffer(rt.fbo)
  gl.deleteTexture(rt.tex)
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), max)
}

function createFormation(flow: number) {
  return { current: flow, previous: flow, progress: 1, weights: layoutVector(flow) }
}

function layoutVector(placement: number): [number, number, number, number] {
  return [
    placement === 0 ? 1 : 0,
    placement === 1 ? 1 : 0,
    placement === 2 ? 1 : 0,
    placement === 3 ? 1 : 0,
  ]
}

function advanceFormation(
  state: ReturnType<typeof createFormation>,
  flow: number,
  elapsed: number,
  duration: number,
  disabled: boolean,
) {
  if (flow !== state.current) {
    state.previous = state.current
    state.current = flow
    state.progress = disabled ? 1 : 0
  } else if (disabled) {
    state.progress = 1
  } else if (state.progress < 1) {
    state.progress = Math.min(1, state.progress + elapsed / Math.max(duration, 0.2))
  }
  const t = state.progress * state.progress * (3 - 2 * state.progress)
  const weights: [number, number, number, number] = [0, 0, 0, 0]
  if (t >= 1 || state.previous === state.current) {
    weights[state.current] = 1
  } else {
    weights[state.previous] = 1 - t
    weights[state.current] = t
  }
  state.weights = weights
}

function resolvePathLength(aspect: number, weights: [number, number, number, number]): number {
  const full = Math.sqrt(Math.pow(2.44 * aspect, 2) + 5)
  if (aspect < 0.82) {
    const mobile = Math.sqrt(Math.pow(2.56 * aspect, 2) + 1)
    return mobile * (weights[0] + weights[1] + weights[2]) + full * weights[3]
  }
  const side = 2.65 + 0.61 * aspect + 0.09 * aspect * aspect
  const center = 2.3 + 2 * aspect + 0.35 * aspect * aspect
  return side * (weights[0] + weights[1]) + center * weights[2] + full * weights[3]
}

function advanceHold(hold: FallbackHoldState, elapsed: number, disabled: boolean): void {
  if (disabled) {
    hold.pointerId = null
    hold.elapsed = 0
    hold.amount = 0
    return
  }
  if (hold.pointerId !== null) {
    hold.elapsed += elapsed
    if (hold.elapsed > 0.28) hold.amount = Math.min(1, hold.amount + elapsed / 0.9)
  } else {
    hold.elapsed = 0
    hold.amount = Math.max(0, hold.amount - elapsed / 0.55)
  }
  if (hold.amount > 0) hold.phase += elapsed * (0.4 + hold.amount * 0.9)
}

function advancePointer(pointer: FallbackPointerState, elapsed: number): void {
  const step = Math.min(elapsed, 0.05)
  if (step <= 0) return
  for (let axis = 0; axis < 2; axis += 1) {
    const targetPos = pointer.raw[axis]
    const displacement = pointer.position[axis] - targetPos
    const velocity = pointer.velocity[axis]
    const factor = Math.exp(-16 * step)
    pointer.position[axis] = targetPos + (displacement + (velocity + 16 * displacement) * step) * factor
    pointer.velocity[axis] = (velocity - (velocity + 16 * displacement) * 16 * step) * factor
  }
  const presenceDisplacement = pointer.presence - pointer.active
  const presenceFactor = Math.exp(-12 * step)
  pointer.presence = clamp(
    pointer.active + (presenceDisplacement + (pointer.presenceVelocity + 12 * presenceDisplacement) * step) * presenceFactor,
    0,
    1,
  )
  pointer.presenceVelocity =
    (pointer.presenceVelocity - (pointer.presenceVelocity + 12 * presenceDisplacement) * 12 * step) * presenceFactor
}

function advanceRipples(ripples: FallbackRippleState[], elapsed: number, disabled: boolean): void {
  for (const ripple of ripples) {
    if (disabled || ripple.strength <= 0) continue
    ripple.age += elapsed
    if (ripple.age >= 1.8) {
      ripple.age = 0
      ripple.strength = 0
    }
  }
}

function mixColor(from: FallbackColor, to: FallbackColor, amount: number): FallbackColor {
  return [
    from[0] + (to[0] - from[0]) * amount,
    from[1] + (to[1] - from[1]) * amount,
    from[2] + (to[2] - from[2]) * amount,
    1,
  ]
}

function resolveQuality(canvas: HTMLCanvasElement): keyof typeof QUALITY_PRESETS {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 6
  const cores = navigator.hardwareConcurrency || 6
  const cssPixels = Math.max(1, canvas.clientWidth * canvas.clientHeight)
  if (canvas.clientWidth < 640 || memory <= 4 || cores <= 4) return 'low'
  if (cssPixels <= 360000 && memory >= 8 && cores >= 12) return 'high'
  return 'medium'
}

function resolveDpr(preset: (typeof QUALITY_PRESETS)[keyof typeof QUALITY_PRESETS], canvas: HTMLCanvasElement): number {
  const cssPixels = Math.max(1, canvas.clientWidth * canvas.clientHeight)
  const cap = Math.sqrt(preset.supersamplePixels / cssPixels)
  return Math.max(1, Math.min(window.devicePixelRatio || 1, preset.dpr, cap))
}

export function startAeroShardsWebglFallback(options: {
  canvas: HTMLCanvasElement
  getSettings: () => FallbackAeroSettings
  pointer: FallbackPointerState
  hold: FallbackHoldState
  ripples: FallbackRippleState[]
  reduceMotion: MediaQueryList
  onFirstFrame: () => void
}): WebglFallbackController | null {
  const { canvas, getSettings, pointer, hold, ripples, reduceMotion, onFirstFrame } = options

  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
    preserveDrawingBuffer: false,
  }) as WebGL2RenderingContext | null

  if (!gl) return null

  const shardProgram = linkProgram(gl, SHARD_VS, SHARD_FS)
  const bloomProgram = linkProgram(gl, FULLSCREEN_VS, BLOOM_FS)
  const blurProgram = linkProgram(gl, FULLSCREEN_VS, BLOOM_BLUR_FS)
  const finishProgram = linkProgram(gl, FULLSCREEN_VS, FINISH_FS)

  if (!shardProgram || !bloomProgram || !blurProgram || !finishProgram) {
    if (shardProgram) gl.deleteProgram(shardProgram)
    if (bloomProgram) gl.deleteProgram(bloomProgram)
    if (blurProgram) gl.deleteProgram(blurProgram)
    if (finishProgram) gl.deleteProgram(finishProgram)
    return null
  }

  const vao = gl.createVertexArray()
  if (!vao) {
    gl.deleteProgram(shardProgram)
    gl.deleteProgram(bloomProgram)
    gl.deleteProgram(blurProgram)
    gl.deleteProgram(finishProgram)
    return null
  }

  const hasHalfFloatRender = Boolean(
    gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'),
  )
  const bloomInternalFormat = hasHalfFloatRender ? gl.RGBA16F : gl.RGBA8
  const bloomType = hasHalfFloatRender ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE

  const preset = QUALITY_PRESETS[resolveQuality(canvas)] || QUALITY_PRESETS.medium
  const initialDpr = resolveDpr(preset, canvas)
  const initW = Math.max(1, Math.round(canvas.clientWidth * initialDpr))
  const initH = Math.max(1, Math.round(canvas.clientHeight * initialDpr))
  canvas.width = initW
  canvas.height = initH

  const initBloomW = Math.max(1, Math.round(canvas.clientWidth * 0.25))
  const initBloomH = Math.max(1, Math.round(canvas.clientHeight * 0.25))

  const sceneTarget = createTarget(gl, initW, initH, gl.RGBA8, gl.UNSIGNED_BYTE)
  let bloomTarget = createTarget(gl, initBloomW, initBloomH, bloomInternalFormat, bloomType)
  let bloomScratchTarget = createTarget(gl, initBloomW, initBloomH, bloomInternalFormat, bloomType)

  // 若半浮点 FBO 在特定核显上不可渲染，自动回落到 RGBA8 FBO
  if (!bloomTarget || !bloomScratchTarget) {
    deleteTarget(gl, bloomTarget)
    deleteTarget(gl, bloomScratchTarget)
    bloomTarget = createTarget(gl, initBloomW, initBloomH, gl.RGBA8, gl.UNSIGNED_BYTE)
    bloomScratchTarget = createTarget(gl, initBloomW, initBloomH, gl.RGBA8, gl.UNSIGNED_BYTE)
  }

  if (!sceneTarget || !bloomTarget || !bloomScratchTarget) {
    deleteTarget(gl, sceneTarget)
    deleteTarget(gl, bloomTarget)
    deleteTarget(gl, bloomScratchTarget)
    gl.deleteVertexArray(vao)
    gl.deleteProgram(shardProgram)
    gl.deleteProgram(bloomProgram)
    gl.deleteProgram(blurProgram)
    gl.deleteProgram(finishProgram)
    return null
  }

  const uShard = {
    uViewport: gl.getUniformLocation(shardProgram, 'uViewport'),
    uShape: gl.getUniformLocation(shardProgram, 'uShape'),
    uEffects: gl.getUniformLocation(shardProgram, 'uEffects'),
    uComposition: gl.getUniformLocation(shardProgram, 'uComposition'),
    uTransport: gl.getUniformLocation(shardProgram, 'uTransport'),
    uFormation: gl.getUniformLocation(shardProgram, 'uFormation'),
    uGather: gl.getUniformLocation(shardProgram, 'uGather'),
    uPointer: gl.getUniformLocation(shardProgram, 'uPointer'),
    uShock: gl.getUniformLocation(shardProgram, 'uShock'),
    uShockB: gl.getUniformLocation(shardProgram, 'uShockB'),
    uShockC: gl.getUniformLocation(shardProgram, 'uShockC'),
    uShockD: gl.getUniformLocation(shardProgram, 'uShockD'),
    uMaterial: gl.getUniformLocation(shardProgram, 'uMaterial'),
    uLight: gl.getUniformLocation(shardProgram, 'uLight'),
    uEnvironment: gl.getUniformLocation(shardProgram, 'uEnvironment'),
    uBaseColor: gl.getUniformLocation(shardProgram, 'uBaseColor'),
    uHighlightColor: gl.getUniformLocation(shardProgram, 'uHighlightColor'),
    uAccentColor: gl.getUniformLocation(shardProgram, 'uAccentColor'),
  }

  const uBloom = {
    uSceneTexture: gl.getUniformLocation(bloomProgram, 'uSceneTexture'),
    uBloomInfo: gl.getUniformLocation(bloomProgram, 'uBloomInfo'),
    uFinishing: gl.getUniformLocation(bloomProgram, 'uFinishing'),
    uBackground: gl.getUniformLocation(bloomProgram, 'uBackground'),
    uTint: gl.getUniformLocation(bloomProgram, 'uTint'),
  }

  const uBlur = {
    uBloomTexture: gl.getUniformLocation(blurProgram, 'uBloomTexture'),
    uDirection: gl.getUniformLocation(blurProgram, 'uDirection'),
  }

  const uFinish = {
    uSceneTexture: gl.getUniformLocation(finishProgram, 'uSceneTexture'),
    uBloomTexture: gl.getUniformLocation(finishProgram, 'uBloomTexture'),
    uPostViewport: gl.getUniformLocation(finishProgram, 'uPostViewport'),
    uFinishing: gl.getUniformLocation(finishProgram, 'uFinishing'),
    uBackground: gl.getUniformLocation(finishProgram, 'uBackground'),
    uTemporal: gl.getUniformLocation(finishProgram, 'uTemporal'),
  }

  let disposed = false
  let visible = true
  let rafId = 0
  let firstFrame = true
  let lastTs = 0
  let flowDistance = 0
  let travelPhase = 0
  let grainTime = 0
  let lastSettingsSignature = ''

  const initSettings = getSettings()
  const placementMotion = createFormation(initSettings.composition)
  const formation = createFormation(initSettings.flow)
  let renderScale = initSettings.scale

  const resize = () => {
    if (disposed) return
    const dpr = resolveDpr(preset, canvas)
    const width = Math.max(1, Math.round(canvas.clientWidth * dpr))
    const height = Math.max(1, Math.round(canvas.clientHeight * dpr))
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    resizeTarget(gl, sceneTarget, width, height)
    const bw = Math.max(1, Math.round(canvas.clientWidth * 0.25))
    const bh = Math.max(1, Math.round(canvas.clientHeight * 0.25))
    resizeTarget(gl, bloomTarget!, bw, bh)
    resizeTarget(gl, bloomScratchTarget!, bw, bh)
  }

  const renderFrame = (timestamp: number) => {
    rafId = 0
    if (disposed || !visible || document.hidden) return

    const current = getSettings()
    const frozen = current.paused || reduceMotion.matches || current.speed <= 0.0001
    const elapsed = lastTs ? Math.min(0.05, Math.max(0, (timestamp - lastTs) / 1000)) : 0
    lastTs = timestamp

    if (!frozen) {
      flowDistance += elapsed * current.speed * 0.34
      grainTime += elapsed
      renderScale += (current.scale - renderScale) * (1 - Math.exp(-elapsed * 12))
    } else {
      renderScale = current.scale
    }

    const outW = Math.max(1, canvas.width)
    const outH = Math.max(1, canvas.height)
    const aspect = outW / outH

    advanceFormation(placementMotion, current.composition, elapsed, current.transitionDuration, frozen)
    const layoutWeights = placementMotion.weights
    if (!frozen) {
      travelPhase =
        (travelPhase + (elapsed * current.speed * 0.34) / resolvePathLength(aspect, layoutWeights)) % 1
    }

    advanceFormation(formation, current.flow, elapsed, current.transitionDuration, frozen)
    advanceHold(hold, elapsed, frozen || !current.holdToGather || current.interaction === INTERACTIONS.none)

    if (current.interaction === INTERACTIONS.none) {
      pointer.active = 0
      pointer.presence = 0
      pointer.velocity[0] = 0
      pointer.velocity[1] = 0
      pointer.presenceVelocity = 0
    } else if (frozen) {
      pointer.position[0] = pointer.raw[0]
      pointer.position[1] = pointer.raw[1]
      pointer.presence = pointer.active
    } else if (pointer.initialized) {
      advancePointer(pointer, elapsed)
    }

    advanceRipples(ripples, elapsed, frozen || current.interaction === INTERACTIONS.none)

    const activeCount = Math.max(700, Math.round(preset.count * current.detailCount))
    const shardWorldSize = 0.0125 * current.shardSize
    const lightPresence = current.interaction === INTERACTIONS.none ? 0 : pointer.presence
    const pointerShiftX = (pointer.position[0] - 0.5) * 0.38 * lightPresence
    const pointerShiftY = (pointer.position[1] - 0.5) * -0.24 * lightPresence
    const lightX = -0.38 + pointerShiftX
    const lightY = 0.58 + pointerShiftY
    const lightLength = Math.hypot(lightX, lightY, 1)
    const interactionSign = current.interaction === INTERACTIONS.attract ? 1 : -1
    const interactionPresence =
      current.interaction === INTERACTIONS.none
        ? 0
        : pointer.presence * current.interactionStrength * interactionSign * (1 - hold.amount)
    const pointerWorldX = ((pointer.position[0] * 2 - 1) * aspect) / renderScale
    const pointerWorldY = (1 - pointer.position[1] * 2) / renderScale
    const inverseScale = 1 / renderScale

    const rippleUniforms = [0, 1, 2, 3].map((i) => {
      const r = ripples[i]
      if (!r) return [0, 0, 0, 0]
      return [
        (r.origin[0] * 2 - 1) * aspect * inverseScale,
        (1 - r.origin[1] * 2) * inverseScale,
        r.age,
        r.strength * current.interactionStrength * current.rippleIntensity * inverseScale,
      ]
    })

    const postEnabled =
      current.bloom > 0.0001 || current.grain > 0.0001 || current.chromaticAberration > 0.000001

    gl.bindVertexArray(vao)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.CULL_FACE)

    // ========== Pass 1: SHARD_SHADER ==========
    gl.bindFramebuffer(gl.FRAMEBUFFER, postEnabled ? sceneTarget.fbo : null)
    gl.viewport(0, 0, outW, outH)
    gl.clearColor(current.background[0], current.background[1], current.background[2], 1)
    gl.clear(gl.COLOR_BUFFER_BIT)

    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(shardProgram)

    gl.uniform4f(uShard.uViewport, aspect, shardWorldSize, renderScale, flowDistance)
    gl.uniform4f(uShard.uShape, current.spread, current.depth, current.turbulence, pointerShiftY)
    gl.uniform4f(uShard.uEffects, current.spin, current.edgeSoftness, current.stretch, current.exposure)
    gl.uniform4f(uShard.uComposition, layoutWeights[0], layoutWeights[1], layoutWeights[2], layoutWeights[3])
    gl.uniform4f(uShard.uTransport, travelPhase, Math.min(1, (1 - Math.max(...layoutWeights)) * 12), 0, 0)
    gl.uniform4f(
      uShard.uFormation,
      formation.weights[0],
      formation.weights[1],
      formation.weights[2],
      formation.weights[3],
    )
    gl.uniform4f(uShard.uGather, pointerWorldX, pointerWorldY, hold.amount, hold.phase)
    gl.uniform4f(
      uShard.uPointer,
      pointerWorldX,
      pointerWorldY,
      current.interactionRadius * 2 * inverseScale,
      interactionPresence * inverseScale,
    )
    gl.uniform4f(uShard.uShock, rippleUniforms[0]![0]!, rippleUniforms[0]![1]!, rippleUniforms[0]![2]!, rippleUniforms[0]![3]!)
    gl.uniform4f(uShard.uShockB, rippleUniforms[1]![0]!, rippleUniforms[1]![1]!, rippleUniforms[1]![2]!, rippleUniforms[1]![3]!)
    gl.uniform4f(uShard.uShockC, rippleUniforms[2]![0]!, rippleUniforms[2]![1]!, rippleUniforms[2]![2]!, rippleUniforms[2]![3]!)
    gl.uniform4f(uShard.uShockD, rippleUniforms[3]![0]!, rippleUniforms[3]![1]!, rippleUniforms[3]![2]!, rippleUniforms[3]![3]!)
    gl.uniform4f(uShard.uMaterial, current.roughness, current.material, current.brightness, current.glow)
    gl.uniform4f(uShard.uLight, lightX / lightLength, lightY / lightLength, 1 / lightLength, pointerShiftX)
    gl.uniform4f(uShard.uEnvironment, current.lightSurface, 0, 0, 0)
    gl.uniform4f(uShard.uBaseColor, current.shard[0], current.shard[1], current.shard[2], 1)
    gl.uniform4f(uShard.uHighlightColor, current.highlight[0], current.highlight[1], current.highlight[2], 1)
    gl.uniform4f(uShard.uAccentColor, current.accent[0], current.accent[1], current.accent[2], 1)

    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, activeCount)

    if (postEnabled) {
      gl.disable(gl.BLEND)
      const bw = bloomTarget!.width
      const bh = bloomTarget!.height
      const tint = mixColor(current.shard, current.accent, 0.4)

      if (current.bloom > 0.0001) {
        // ========== Pass 2: BLOOM_SHADER (prefilter) ==========
        gl.bindFramebuffer(gl.FRAMEBUFFER, bloomTarget!.fbo)
        gl.viewport(0, 0, bw, bh)
        gl.useProgram(bloomProgram)
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, sceneTarget.tex)
        gl.uniform1i(uBloom.uSceneTexture, 0)
        gl.uniform4f(uBloom.uBloomInfo, 1 / bw, 1 / bh, 0.2, 0.12)
        gl.uniform4f(
          uBloom.uFinishing,
          current.bloom,
          current.grain,
          current.chromaticAberration,
          current.lightSurface,
        )
        gl.uniform4f(uBloom.uBackground, current.background[0], current.background[1], current.background[2], 1)
        gl.uniform4f(uBloom.uTint, tint[0], tint[1], tint[2], 1)
        gl.drawArrays(gl.TRIANGLES, 0, 3)

        // ========== Pass 3a: BLOOM_BLUR_SHADER (Horizontal) ==========
        gl.bindFramebuffer(gl.FRAMEBUFFER, bloomScratchTarget!.fbo)
        gl.viewport(0, 0, bw, bh)
        gl.useProgram(blurProgram)
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, bloomTarget!.tex)
        gl.uniform1i(uBlur.uBloomTexture, 0)
        gl.uniform4f(uBlur.uDirection, 1 / bw, 0, 0, 0)
        gl.drawArrays(gl.TRIANGLES, 0, 3)

        // ========== Pass 3b: BLOOM_BLUR_SHADER (Vertical) ==========
        gl.bindFramebuffer(gl.FRAMEBUFFER, bloomTarget!.fbo)
        gl.viewport(0, 0, bw, bh)
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, bloomScratchTarget!.tex)
        gl.uniform1i(uBlur.uBloomTexture, 0)
        gl.uniform4f(uBlur.uDirection, 0, 1 / bh, 0, 0)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }

      // ========== Pass 4: FINISH_SHADER (Chromatic Aberration + Bloom + Grain) ==========
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, outW, outH)
      gl.useProgram(finishProgram)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, sceneTarget.tex)
      gl.uniform1i(uFinish.uSceneTexture, 0)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, bloomTarget!.tex)
      gl.uniform1i(uFinish.uBloomTexture, 1)
      gl.uniform4f(uFinish.uPostViewport, outW, outH, 1 / outW, 1 / outH)
      gl.uniform4f(
        uFinish.uFinishing,
        current.bloom,
        current.grain,
        current.chromaticAberration,
        current.lightSurface,
      )
      gl.uniform4f(uFinish.uBackground, current.background[0], current.background[1], current.background[2], 1)
      gl.uniform4f(uFinish.uTemporal, grainTime, 0, 0, 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    if (firstFrame) {
      firstFrame = false
      onFirstFrame()
    }

    lastSettingsSignature = current.signature
    if (!frozen) {
      rafId = requestAnimationFrame(renderFrame)
    }
  }

  const wake = () => {
    if (disposed || !visible || document.hidden) return
    const current = getSettings()
    const frozen = current.paused || reduceMotion.matches || current.speed <= 0.0001
    if (frozen && !firstFrame && current.signature === lastSettingsSignature) return
    if (!rafId) {
      lastTs = 0
      rafId = requestAnimationFrame(renderFrame)
    }
  }

  resize()
  wake()

  return {
    wake,
    setVisible(next: boolean) {
      visible = next
      if (!visible && rafId) {
        cancelAnimationFrame(rafId)
        rafId = 0
      } else if (visible) {
        wake()
      }
    },
    resize() {
      resize()
      wake()
    },
    dispose() {
      disposed = true
      if (rafId) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
      deleteTarget(gl, sceneTarget)
      deleteTarget(gl, bloomTarget)
      deleteTarget(gl, bloomScratchTarget)
      gl.deleteVertexArray(vao)
      gl.deleteProgram(shardProgram)
      gl.deleteProgram(bloomProgram)
      gl.deleteProgram(blurProgram)
      gl.deleteProgram(finishProgram)
    },
  }
}
