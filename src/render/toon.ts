import * as THREE from "three";

/**
 * Look of the videos: flat, slightly shaded colours with a thick dark
 * outline around every body part, like a cut-out cartoon placed in 3D.
 *
 * - Toon shading: three light bands, so forms read as 3D but stay flat.
 * - Outline: the "inverted hull" trick. A copy of the mesh is pushed out
 *   along its normals and drawn from the inside in near-black, so it shows
 *   only as a rim around the silhouette.
 */

export const OUTLINE_COLOR = "#14121f";

let gradient: THREE.DataTexture | null = null;

function toonGradient(): THREE.DataTexture {
  if (gradient) return gradient;
  // Three bands: shadow, mid, lit.
  const steps = new Uint8Array([150, 150, 150, 255, 205, 205, 205, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(steps, 3, 1, THREE.RGBAFormat);
  gradient.minFilter = THREE.NearestFilter;
  gradient.magFilter = THREE.NearestFilter;
  gradient.needsUpdate = true;
  return gradient;
}

export function toonMaterial(color: THREE.ColorRepresentation, map?: THREE.Texture): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color: map ? "#ffffff" : color, map: map ?? null, gradientMap: toonGradient() });
}

const outlineMaterials = new Map<number, THREE.ShaderMaterial>();

/** Outline material that grows each vertex along its normal by `thickness` world units. */
export function outlineMaterial(thickness: number): THREE.ShaderMaterial {
  const key = Math.round(thickness * 10000);
  const cached = outlineMaterials.get(key);
  if (cached) return cached;
  const material = new THREE.ShaderMaterial({
    uniforms: { thickness: { value: thickness }, color: { value: new THREE.Color(OUTLINE_COLOR) } },
    vertexShader: /* glsl */ `
      uniform float thickness;
      void main() {
        vec3 grown = position + normalize(normal) * thickness;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(grown, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      void main() { gl_FragColor = vec4(color, 1.0); }
    `,
    side: THREE.BackSide,
  });
  outlineMaterials.set(key, material);
  return material;
}

/**
 * A toon-shaded mesh with its outline hull as a child. Thickness is in
 * world units, so a hand and a torso get the same line weight.
 */
export function outlined(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  thickness = 0.022,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  if (thickness > 0) {
    const hull = new THREE.Mesh(geometry, outlineMaterial(thickness));
    hull.name = "outline";
    hull.raycast = () => {};
    mesh.add(hull);
  }
  return mesh;
}

/** Thin ink lines along the hard edges of set pieces (walls, furniture). */
export function inkEdges(mesh: THREE.Mesh, opacity = 0.55): THREE.Mesh {
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(mesh.geometry, 30),
    new THREE.LineBasicMaterial({ color: OUTLINE_COLOR, transparent: opacity < 1, opacity }),
  );
  mesh.add(edges);
  return mesh;
}
