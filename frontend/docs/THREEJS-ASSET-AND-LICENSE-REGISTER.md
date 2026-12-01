# Three.js asset and licence register

| Item | Version | Licence | Use | Shipped to |
| --- | --- | --- | --- | --- |
| three | 0.187.0 | MIT | WebGL renderer, geometry, materials | Home Page lazy chunk only |
| three/examples/jsm/lines (Line2, LineMaterial, LineSegments2) | 0.187.0 | MIT (part of three) | Wide, progressively drawn lines | Same chunk |
| gsap + ScrollTrigger | 3.15.1 | GSAP Standard "no charge" licence (https://gsap.com/standard-license) — free, **not open source** | Scroll-linked progress | Home Page lazy chunks only |
| @types/three | 0.187.0 | MIT | Types (dev only) | Not shipped |
| House, parcel, landscaping model | — | Original procedural geometry written for BuildMind (`house-model-data.ts`) | 3D scene and SVG fallback | Home Page |
| Textures, HDR maps, GLB/GLTF models, DRACO decoder | — | **None used** | — | — |
| Fonts in canvas labels | Poppins via @fontsource/poppins 5.3.0 | SIL OFL 1.1 | Dimension and room labels | Already self-hosted |

GLTFLoader and DRACOLoader were not needed: the model is procedural, so there are no external model files to load, compress or license.

**Action for the Team Captain:** confirm that the GSAP Standard licence terms are acceptable for BuildMind. If not, GSAP can be replaced by a small native scroll-progress observer without changing the scene.

## Auth screens photograph (branch feature/auth-photo-redesign)

| File | Source | Licence | Used in |
| --- | --- | --- | --- |
| `public/assets/marketing/buildmind-villa-pexels-28915352-1600.jpg` (1600 px wide derivative, 286,560 bytes, SHA-256 `CE21CFD9A4D032B53607B743B9DB779C107ECBAF4E73682DD9B66370F22733ED`) of the original `buildmind-villa-pexels-28915352.jpg` (819,429 bytes, kept) | Vero Benedini, [Pexels photo 28915352](https://www.pexels.com/photo/luxury-villa-with-pool-in-tropical-setting-28915352/) (source URL as recorded in `docs/cinematic-v2/ASSET-LICENSE-REGISTER.md`) | Pexels License | `AuthLayout` (`src/app/layouts/auth-layout/auth-layout.ts`): left panel on desktop and a short strip above the form on smaller screens. The original file is still used by the public home hero. |
