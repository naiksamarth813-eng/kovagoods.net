'use client';

import { useEffect, useRef, type CSSProperties, type HTMLAttributes } from 'react';
import './LineSpiral.css';

const MAX_COLORS = 8;
const INTRO_SECONDS = 1.6;

const VERTEX = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const SCENE = `#version 300 es
precision highp float;

const int MAX_COLORS = 8;
const float TAU = 6.28318530718;

uniform vec2 uResolution;
uniform float uRatio;
uniform float uTime;
uniform vec2 uSteer;
uniform vec3 uBurst;
uniform vec3 uColors[MAX_COLORS];
uniform int uColorCount;
uniform float uGlow;
uniform float uStreaks;
uniform float uWarp;
uniform float uTwist;
uniform float uLines;
uniform float uLayers;
uniform float uBrightness;
uniform float uOpacity;
uniform float uReveal;

out vec4 outColor;

float hash(float n) {
  return fract(sin(n * 127.1 + 31.7) * 43758.5453123);
}

vec3 tint(float t) {
  int count = clamp(uColorCount, 1, MAX_COLORS);
  if (count == 1) {
    return uColors[0];
  }
  float scaled = clamp(fract(t), 0.0, 0.999999) * float(count - 1);
  int idx0 = clamp(int(floor(scaled)), 0, MAX_COLORS - 1);
  int idx1 = clamp(min(idx0 + 1, count - 1), 0, MAX_COLORS - 1);
  return mix(uColors[idx0], uColors[idx1], fract(scaled));
}

void main() {
  float minSide = max(1.0, min(uResolution.x, uResolution.y));
  vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution) / (minSide * 0.5);
  uv -= uSteer * (0.28 + 0.14 * length(uv));

  float r = length(uv);
  float angle = atan(uv.y, uv.x);

  float warpWave = sin(angle * 3.0 - uTime * 0.7 + r * 2.4) * uWarp * 0.22;
  float warpedR = max(0.002, r + warpWave * smoothstep(0.05, 0.95, r));

  vec3 accum = vec3(0.0);
  int layerCount = clamp(int(round(uLayers)), 1, 5);
  float lineCount = clamp(uLines, 8.0, 120.0);

  for (int l = 0; l < 5; l++) {
    if (l >= layerCount) break;
    float lf = float(l);
    float layerRatio = lf / max(1.0, float(layerCount - 1));
    float dir = mod(lf, 2.0) < 0.5 ? 1.0 : -1.0;

    float spiralAngle =
      angle / TAU +
      dir * uTwist * (0.22 + 0.12 * lf) * log(1.0 + warpedR * 2.1) -
      dir * uTime * (0.045 + 0.025 * lf);

    float sector = spiralAngle * lineCount;
    float cell = floor(sector);

    float layerLines = 0.0;
    vec3 layerGlow = vec3(0.0);

    for (int k = -1; k <= 1; k++) {
      float id = mod(cell + float(k), lineCount);
      float h1 = hash(id + lf * 53.0);
      float h2 = hash(id * 2.3 + lf * 97.0 + 11.0);
      float h3 = hash(id * 5.1 + lf * 149.0 + 29.0);

      float center = cell + float(k) + 0.5 + (h1 - 0.5) * 0.45;
      float pxDist = abs(sector - center) * (TAU * warpedR * minSide * 0.5) / lineCount;
      float strokeWidth = (0.85 + 0.55 * (1.0 - layerRatio)) * max(0.75, uRatio);

      float hairline = smoothstep(strokeWidth + max(0.75, uRatio) * 1.4, max(0.0, strokeWidth - max(0.75, uRatio) * 0.4), pxDist);
      float halo = exp(-pxDist / max(1.0, (2.8 + uGlow * 4.6) * max(0.75, uRatio)));

      float phase = warpedR * (1.6 + h2 * 1.3) - uTime * (0.65 + h3 * 0.75) + h1 * 7.0;
      float dash = pow(max(0.0, sin(phase * TAU)), 3.0);
      float streakMask = mix(0.32, 1.0, dash * smoothstep(0.15, 0.95, uStreaks));

      float burstRing = uBurst.y * exp(-pow((warpedR - uBurst.x) / max(0.05, uBurst.z), 2.0));
      float energy = (hairline * (1.0 + 1.7 * streakMask) + halo * 0.68 * uGlow * (0.65 + streakMask)) *
                     (1.0 + burstRing * 1.75);

      vec3 c = tint(h2 + lf * 0.23 + warpedR * 0.14 - uTime * 0.03);
      layerLines += hairline * streakMask;
      layerGlow += mix(c, vec3(1.0), burstRing * 0.45 + dash * 0.12 * uStreaks) * energy;
    }

    float radialEnvelope = smoothstep(0.05, 0.40, warpedR) * exp(-max(0.0, warpedR - 0.35) * 0.58);
    float layerWeight = mix(1.0, 0.70, layerRatio);
    accum += (layerGlow + tint(layerRatio * 0.5 + 0.1) * layerLines * 0.22) * radialEnvelope * layerWeight;
  }

  float centerClear = smoothstep(0.04, 0.44, r);
  float outerVignette = smoothstep(1.95, 0.45, r);
  float ambient = exp(-abs(r - 0.65) * 2.2) * 0.15 * uGlow;
  vec3 ambientColor = tint(angle / TAU + uTime * 0.02) * ambient;

  float revealMask = smoothstep(0.0, 1.0, uReveal);
  vec3 color = (accum * mix(0.45, 1.0, centerClear) + ambientColor) * uBrightness * outerVignette * revealMask;
  vec3 mapped = (1.0 - exp(-color * 1.38)) * uOpacity;
  float alpha = clamp(max(mapped.r, max(mapped.g, mapped.b)), 0.0, 1.0);
  outColor = vec4(mapped, alpha);
}`;

type RGB = [number, number, number];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const compile = (gl: WebGL2RenderingContext, type: number, source: string) => {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
};

const link = (gl: WebGL2RenderingContext) => {
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, SCENE);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.bindAttribLocation(program, 0, 'aPosition');
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  const uniforms: Record<string, WebGLUniformLocation | null> = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i);
    if (info) uniforms[info.name] = gl.getUniformLocation(program, info.name);
  }
  return { program, uniforms };
};

export interface LineSpiralProps extends Omit<HTMLAttributes<HTMLDivElement>, 'style' | 'onError'> {
  colors?: string[];
  glow?: number;
  streaks?: number;
  warp?: number;
  twist?: number;
  lines?: number;
  layers?: number;
  speed?: number;
  brightness?: number;
  opacity?: number;
  mouseInteraction?: boolean;
  mouseStrength?: number;
  clickBurst?: boolean;
  intro?: boolean;
  dpr?: number;
  className?: string;
  style?: CSSProperties;
  onError?: () => void;
}

const DEFAULT_COLORS = ['#ffffff', '#d4d4d8', '#71717a'];

const LineSpiral = ({
  colors = DEFAULT_COLORS,
  glow = 1.15,
  streaks = 0.72,
  warp = 0.42,
  twist = 1.35,
  lines = 48,
  layers = 3,
  speed = 0.65,
  brightness = 1.05,
  opacity = 0.95,
  mouseInteraction = true,
  mouseStrength = 0.2,
  clickBurst = true,
  intro = true,
  dpr,
  className = '',
  style,
  onError,
  ...rest
}: LineSpiralProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wakeRef = useRef<(() => void) | null>(null);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const normalizedColors = (colors && colors.length > 0 ? colors : DEFAULT_COLORS).slice(0, MAX_COLORS);
  const settings = {
    colors: normalizedColors,
    glow: clamp(glow, 0, 3),
    streaks: clamp(streaks, 0, 1),
    warp: clamp(warp, 0, 2),
    twist: clamp(twist, -4, 4),
    lines: clamp(Math.round(lines), 8, 120),
    layers: clamp(Math.round(layers), 1, 5),
    speed: Math.max(0, speed),
    brightness: clamp(brightness, 0, 3),
    opacity: clamp(opacity, 0, 1),
    mouseInteraction,
    mouseStrength: clamp(mouseStrength, 0, 1.5),
    clickBurst,
    intro,
    dpr,
  };
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return undefined;

    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
    });
    if (!gl) {
      onErrorRef.current?.();
      return undefined;
    }

    const program = link(gl);
    if (!program) {
      onErrorRef.current?.();
      return undefined;
    }

    const u = program.uniforms;
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const glRenderer = String(
      (debugInfo ? gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || ''
    );
    const isSoftwareGl = /swiftshader|llvmpipe|software|mesa offscreen/i.test(glRenderer);

    const buffer = gl.createBuffer();
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const cache = new Map<string, RGB>();
    const parseColor = (value: string, fallback: RGB): RGB => {
      const key = String(value || '').trim();
      if (!key) return fallback;
      const cached = cache.get(key);
      if (cached) return cached;
      let rgb = fallback;
      if (probe) {
        probe.clearRect(0, 0, 1, 1);
        probe.fillStyle = '#000000';
        probe.fillStyle = key;
        probe.fillRect(0, 0, 1, 1);
        const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
        rgb = [r / 255, g / 255, b / 255];
      }
      cache.set(key, rgb);
      return rgb;
    };

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const pointer = { x: 0, y: 0, inside: false };
    const steer = { x: 0, y: 0 };
    const burst = { age: 10 };
    let time = 0;
    let reveal = settingsRef.current.intro && !reduce && !isSoftwareGl ? 0 : 1;
    let raf = 0;
    let throttleTimer = 0;
    let last = 0;
    let visible = true;

    const colorBuffer = new Float32Array(MAX_COLORS * 3);

    const render = () => {
      const s = settingsRef.current;
      const width = canvas.width;
      const height = canvas.height;
      const ratio = width / Math.max(1, container.clientWidth);
      const count = clamp(s.colors.length, 1, MAX_COLORS);

      for (let i = 0; i < MAX_COLORS; i++) {
        const src = s.colors[Math.min(i, count - 1)] || DEFAULT_COLORS[0];
        const rgb = parseColor(src, [1.0, 1.0, 1.0]);
        colorBuffer[i * 3] = rgb[0];
        colorBuffer[i * 3 + 1] = rgb[1];
        colorBuffer[i * 3 + 2] = rgb[2];
      }

      const burstRadius = burst.age * 1.45;
      const burstLevel =
        burst.age < 1.8 ? Math.min(1, burst.age / 0.08) * Math.exp(-burst.age * 2.1) : 0;
      const easedReveal = reveal * reveal * (3 - 2 * reveal);

      gl.viewport(0, 0, width, height);
      gl.useProgram(program.program);
      gl.bindVertexArray(vao);

      gl.uniform2f(u.uResolution, width, height);
      gl.uniform1f(u.uRatio, ratio);
      gl.uniform1f(u.uTime, time);
      gl.uniform2f(u.uSteer, steer.x, steer.y);
      gl.uniform3f(u.uBurst, burstRadius, burstLevel, 0.16);
      if (u['uColors[0]']) gl.uniform3fv(u['uColors[0]'], colorBuffer);
      else if (u.uColors) gl.uniform3fv(u.uColors, colorBuffer);
      gl.uniform1i(u.uColorCount, count);
      gl.uniform1f(u.uGlow, s.glow);
      gl.uniform1f(u.uStreaks, s.streaks);
      gl.uniform1f(u.uWarp, s.warp);
      gl.uniform1f(u.uTwist, s.twist);
      gl.uniform1f(u.uLines, s.lines);
      gl.uniform1f(u.uLayers, s.layers);
      gl.uniform1f(u.uBrightness, s.brightness);
      gl.uniform1f(u.uOpacity, s.opacity);
      gl.uniform1f(u.uReveal, easedReveal);

      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const scheduleNext = () => {
      if (raf || throttleTimer || !visible || document.hidden) return;
      if (isSoftwareGl) {
        throttleTimer = window.setTimeout(() => {
          throttleTimer = 0;
          if (visible && !document.hidden && !raf) {
            raf = requestAnimationFrame(frame);
          }
        }, 1200);
        return;
      }
      raf = requestAnimationFrame(frame);
    };

    const frame = (now: number) => {
      raf = 0;
      if (!visible || document.hidden) return;
      const s = settingsRef.current;
      const dt = last ? clamp((now - last) / 1000, 0.0005, 0.05) : 1 / 60;
      last = now;
      const motion = reduce ? 0 : 1;
      time += dt * s.speed * motion;
      burst.age += dt;
      if (s.intro && !reduce && !isSoftwareGl && reveal < 1) {
        reveal = Math.min(1, reveal + dt / INTRO_SECONDS);
      } else {
        reveal = 1;
      }

      const engaged = s.mouseInteraction && pointer.inside && !reduce;
      const reach = s.mouseStrength * 2.0;
      const targetX = engaged ? pointer.x * reach : 0;
      const targetY = engaged ? pointer.y * reach : 0;
      const follow = 1 - Math.exp(-dt / 0.45);
      steer.x += (targetX - steer.x) * follow;
      steer.y += (targetY - steer.y) * follow;

      render();
      const settled =
        Math.abs(targetX - steer.x) < 0.0005 && Math.abs(targetY - steer.y) < 0.0005;
      if (motion > 0 || !settled || reveal < 1 || burst.age < 1.8) {
        scheduleNext();
      } else {
        last = 0;
      }
    };

    const wake = () => {
      scheduleNext();
    };

    const resize = () => {
      const s = settingsRef.current;
      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);
      const requestedRatio = Math.min(s.dpr || window.devicePixelRatio || 1, 2);
      const ratio = isSoftwareGl ? Math.min(requestedRatio, 0.25) : requestedRatio;
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      render();
      wake();
    };

    const locate = (event: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      pointer.inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
      const scale = Math.min(rect.width, rect.height) * 0.5;
      pointer.x = (x - rect.width / 2) / Math.max(1, scale);
      pointer.y = (rect.height / 2 - y) / Math.max(1, scale);
    };

    const onPointerMove = (event: PointerEvent) => {
      locate(event);
      wake();
    };

    const onPointerDown = (event: PointerEvent) => {
      locate(event);
      if (!pointer.inside || !settingsRef.current.clickBurst || reduce) return;
      burst.age = 0;
      wake();
    };

    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') pointer.inside = false;
    };

    const onPointerLeave = () => {
      pointer.inside = false;
    };

    const onVisibility = () => {
      last = 0;
      wake();
    };

    const onContextLost = (event: Event) => {
      event.preventDefault();
      cancelAnimationFrame(raf);
      window.clearTimeout(throttleTimer);
      raf = 0;
      throttleTimer = 0;
      onErrorRef.current?.();
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    const intersection = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      if (visible) {
        last = 0;
        wake();
      }
    });
    intersection.observe(container);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    document.documentElement.addEventListener('pointerleave', onPointerLeave);
    document.addEventListener('visibilitychange', onVisibility);
    canvas.addEventListener('webglcontextlost', onContextLost);
    resize();

    let lastDpr = settingsRef.current.dpr;
    wakeRef.current = () => {
      const s = settingsRef.current;
      if (s.dpr !== lastDpr) {
        lastDpr = s.dpr;
        resize();
        return;
      }
      if (!raf) render();
      wake();
    };

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(throttleTimer);
      wakeRef.current = null;
      resizeObserver.disconnect();
      intersection.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      document.documentElement.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      gl.deleteProgram(program.program);
      gl.deleteBuffer(buffer);
      gl.deleteVertexArray(vao);
      if (!canvas.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, []);

  useEffect(() => {
    wakeRef.current?.();
  });

  return (
    <div
      ref={containerRef}
      className={`line-spiral${className ? ` ${className}` : ''}`}
      style={style}
      {...rest}
    >
      <canvas ref={canvasRef} className="line-spiral__canvas" aria-hidden="true" />
    </div>
  );
};

export default LineSpiral;
