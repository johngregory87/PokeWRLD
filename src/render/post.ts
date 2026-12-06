import * as THREE from 'three';

/** Tilt-shift + vignette + gentle grade. Renders the scene into an MSAA target first. */
export class PostFX {
  private readonly target: THREE.WebGLRenderTarget;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: THREE.ShaderMaterial;
  private readonly quad: THREE.Mesh;

  constructor() {
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.target.texture },
        uTexel: { value: new THREE.Vector2(1, 1) },
        uBlur: { value: 1 },
        uFocus: { value: 0.46 },
      },
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse;
        uniform vec2 uTexel;
        uniform float uBlur;
        uniform float uFocus;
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
          float luma = dot(colour, vec3(0.2126, 0.7152, 0.0722));
          colour = mix(vec3(luma), colour, 1.1);
          vec2 q = (vUv - 0.5) * vec2(1.0, 1.25);
          colour *= mix(0.78, 1.0, smoothstep(0.85, 0.3, length(q)));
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
    this.material.uniforms.uTexel.value.set(1 / w, 1 / h).multiplyScalar(pixelRatio);
  }

  setBlur(amount: number): void { this.material.uniforms.uBlur.value = amount; }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.target.dispose();
    this.material.dispose();
    this.quad.geometry.dispose();
  }
}
