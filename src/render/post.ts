import * as THREE from 'three';

const FULLSCREEN_VERTEX = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/**
 * Scene → MSAA HDR target → soft bloom (bright-pass, two blurred mips) → tilt-shift, grade, vignette.
 * The grade aims for a bright, saturated "toy diorama" look: lifted greens, warm highlights, cool shadows.
 */
export class PostFX {
  private readonly target: THREE.WebGLRenderTarget;
  private readonly bloomA: THREE.WebGLRenderTarget;
  private readonly bloomB: THREE.WebGLRenderTarget;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: THREE.ShaderMaterial;
  private readonly brightMaterial: THREE.ShaderMaterial;
  private readonly blurMaterial: THREE.ShaderMaterial;
  private readonly quad: THREE.Mesh;

  constructor() {
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    const half = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.bloomA = new THREE.WebGLRenderTarget(1, 1, half);
    this.bloomB = new THREE.WebGLRenderTarget(1, 1, half);

    this.brightMaterial = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: this.target.texture }, uThreshold: { value: 0.9 }, uTexel: { value: new THREE.Vector2(1, 1) } },
      depthTest: false, depthWrite: false, vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse; uniform float uThreshold; uniform vec2 uTexel; varying vec2 vUv;
        vec3 pick(vec2 o) {
          vec3 c = texture2D(tDiffuse, vUv + o * uTexel).rgb;
          float l = max(c.r, max(c.g, c.b));
          return c * smoothstep(uThreshold, uThreshold + 0.6, l);
        }
        void main() {
          // 4-tap box downsample keeps small lights from flickering.
          vec3 c = pick(vec2(-1.0, -1.0)) + pick(vec2(1.0, -1.0)) + pick(vec2(-1.0, 1.0)) + pick(vec2(1.0, 1.0));
          gl_FragColor = vec4(c * 0.25, 1.0);
        }`,
    });
    this.blurMaterial = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uDirection: { value: new THREE.Vector2(1, 0) } },
      depthTest: false, depthWrite: false, vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse; uniform vec2 uDirection; varying vec2 vUv;
        void main() {
          vec3 c = texture2D(tDiffuse, vUv).rgb * 0.2270;
          c += texture2D(tDiffuse, vUv + uDirection * 1.3846).rgb * 0.3162;
          c += texture2D(tDiffuse, vUv - uDirection * 1.3846).rgb * 0.3162;
          c += texture2D(tDiffuse, vUv + uDirection * 3.2308).rgb * 0.0703;
          c += texture2D(tDiffuse, vUv - uDirection * 3.2308).rgb * 0.0703;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.target.texture },
        tBloom: { value: this.bloomA.texture },
        uTexel: { value: new THREE.Vector2(1, 1) },
        uBlur: { value: 1 },
        uFocus: { value: 0.46 },
        uBloom: { value: 0.35 },
        uNight: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse;
        uniform sampler2D tBloom;
        uniform vec2 uTexel;
        uniform float uBlur;
        uniform float uFocus;
        uniform float uBloom;
        uniform float uNight;
        varying vec2 vUv;
        vec3 tap(vec2 o) { return texture2D(tDiffuse, vUv + o).rgb; }
        void main() {
          vec3 colour = texture2D(tDiffuse, vUv).rgb;
          float band = abs(vUv.y - uFocus);
          float amount = smoothstep(0.17, 0.56, band) * uBlur;
          if (amount > 0.01) {
            vec2 r = uTexel * amount * 5.5;
            vec3 sum = colour;
            sum += tap(vec2( 0.000,  1.000) * r);
            sum += tap(vec2( 0.866,  0.500) * r);
            sum += tap(vec2( 0.866, -0.500) * r);
            sum += tap(vec2( 0.000, -1.000) * r);
            sum += tap(vec2(-0.866, -0.500) * r);
            sum += tap(vec2(-0.866,  0.500) * r);
            sum += tap(vec2( 0.500,  0.000) * r);
            sum += tap(vec2(-0.250,  0.433) * r);
            sum += tap(vec2(-0.250, -0.433) * r);
            colour = sum / 10.0;
          }
          // Soft glow from bright surfaces and lamps.
          colour += texture2D(tBloom, vUv).rgb * uBloom;
          // Grade (linear, before tone mapping): richer colour, warm lights, cool shadows.
          float luma = dot(colour, vec3(0.2126, 0.7152, 0.0722));
          colour = mix(vec3(luma), colour, mix(1.15, 1.06, uNight));
          float lift = smoothstep(0.0, 0.6, luma);
          colour *= mix(vec3(0.93, 0.98, 1.08), vec3(1.04, 1.0, 0.95), lift);
          vec2 q = (vUv - 0.5) * vec2(1.0, 1.25);
          colour *= mix(0.74, 1.0, smoothstep(0.85, 0.3, length(q)));
          gl_FragColor = vec4(colour, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    const w = Math.max(1, Math.floor(width * pixelRatio)), h = Math.max(1, Math.floor(height * pixelRatio));
    this.target.setSize(w, h);
    const bw = Math.max(1, Math.floor(w / 4)), bh = Math.max(1, Math.floor(h / 4));
    this.bloomA.setSize(bw, bh);
    this.bloomB.setSize(bw, bh);
    this.brightMaterial.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.material.uniforms.uTexel.value.set(1 / w, 1 / h).multiplyScalar(pixelRatio);
  }

  setBlur(amount: number): void { this.material.uniforms.uBlur.value = amount; }
  /** Bloom strength and how night-like the grade should be (0 day → 1 night). */
  setLook(bloom: number, night: number): void {
    this.material.uniforms.uBloom.value = bloom;
    this.material.uniforms.uNight.value = night;
  }

  private pass(renderer: THREE.WebGLRenderer, material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.camera);
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    const toneMapping = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    this.pass(renderer, this.brightMaterial, this.bloomA);
    const texel = new THREE.Vector2(1 / this.bloomA.width, 1 / this.bloomA.height);
    for (let i = 0; i < 2; i++) {
      this.blurMaterial.uniforms.tDiffuse.value = this.bloomA.texture;
      this.blurMaterial.uniforms.uDirection.value.set(texel.x * (1 + i), 0);
      this.pass(renderer, this.blurMaterial, this.bloomB);
      this.blurMaterial.uniforms.tDiffuse.value = this.bloomB.texture;
      this.blurMaterial.uniforms.uDirection.value.set(0, texel.y * (1 + i));
      this.pass(renderer, this.blurMaterial, this.bloomA);
    }
    renderer.toneMapping = toneMapping;
    this.pass(renderer, this.material, null);
  }

  dispose(): void {
    this.target.dispose();
    this.bloomA.dispose();
    this.bloomB.dispose();
    this.material.dispose();
    this.brightMaterial.dispose();
    this.blurMaterial.dispose();
    this.quad.geometry.dispose();
  }
}
