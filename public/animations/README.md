# Forge3D Animation Library

Drop humanoid `.glb` animation clips into this folder and register them in `index.json`:

```json
[
  {
    "id": "happy-idle",
    "title": "Happy Idle",
    "category": "Idle",
    "file": "/animations/happy-idle.glb",
    "license": "CC0-1.0",
    "author": "Creator Name",
    "source_url": "https://example.com/animation"
  }
]
```

## Rules

- **License requirement**: ONLY `CC0` or `CC-BY` (e.g. `CC0-1.0`, `CC-BY-4.0`) animation files may be added to this directory.
- **Attribution**: Every entry listed in `index.json` is automatically credited on `/credits` with `<title> by <author>, <license>` and a link to `source_url`.
- **Categories**: Use `"Dance"`, `"Idle"`, `"Walk/Run"`, `"Fun"`, or `"Object FX"`.
- **Bone Retargeting**: Clips are retargeted onto rigged models via `SkeletonUtils.retargetClip` using the bone name aliases in `lib/boneMap.ts`.
