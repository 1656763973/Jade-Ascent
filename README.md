# Jadeward (玉霄飞升) — Ink-Wash Xianxia 3D Prototype

> **Jadeward (玉霄飞升)** is an open-source 3D ink-wash (水墨) xianxia (修仙) PC game prototype inspired by *鬼谷八荒*. Explore a brush-painted mountain world in first person, approach a sect within 500 li and press F to enter a procedurally built immortal palace, then switch to a Black-Myth: Wukong-style third-person view to walk its halls. Sword-flight (御剑) unlocks at the 元婴 (Nascent Soul) realm.
>
> The playable build uses a localized Three.js r128 with custom bloom/afterimage post-FX and procedural PBR palace materials. A Unity 2022 LTS + URP branch adds real `CharacterController` collision and supports dropping in an AI-generated `.glb` palace for film-grade detail. A tiny Node server serves UTF-8 + HTTP Range so it runs fully offline.
>
> Early prototype: the experience works, but palace fidelity is procedural geometry, not sculpted art. Better models and ink shaders are welcome. BSD 3-Clause licensed.

*Repository name: **Jadeward** (玉霄飞升). Rename the project folder / GitHub repo to `jadeward` to match the title.*

---

## ✨ Features

- **Ink-wash open world** — first-person 3D mountains rendered with a 7-tier ink-line aesthetic and a custom post-processing chain (UnrealBloom + Afterimage) for a living brush-painting feel.
- **Sect entry system** — approach any sect within **500 li** of its heart and press **F** to step inside.
- **Procedural immortal palace (仙宫)** — towering stone columns, a grand hall, ceremonial gates, a star-dome ceiling, and drifting spirit particles, with procedural PBR materials (normal + roughness maps generated from height fields) so you can read the grain of every pillar.
- **Black-Myth: Wukong-style locomotion** — inside a sect the camera switches to a third-person over-the-shoulder view; walk / jog with WASD + mouse-look, exactly like a soulslike.
- **Cultivation realm system** — realm progression gates abilities; **sword-flight (御剑)** unlocks at the **元婴 (Nascent Soul)** realm.
- **Real collision** — the Unity branch uses `CharacterController` physics, so you bump into and slide along pillars, walls and altars instead of clipping through them.
- **Fully localized build** — the Three.js prototype ships with Chinese UI and **no external CDN** dependencies.

## 🛠 Tech Stack

| Phase | Engine | Notes |
|-------|--------|-------|
| Prototype (playable now) | **Three.js r128** (localized) | Custom post-FX, procedural palace, approximate collision |
| Current / next (recommended) | **Unity 2022 LTS + URP** | AI-generated glTF from reference video, `CharacterController` collision, Bloom VFX |

A tiny Node static server (`server.js`) is included — it serves UTF-8 correctly and supports HTTP **Range (206)** requests so video textures play in-browser.

## 📦 Status — Honest

This is an **early prototype**, not a shippable game. Two things are true at once:

1. The *experience* (entering a sect, walking a palace in third person, sword-flight at 元婴) is already demonstrable.
2. The *fidelity* of the palace is currently **procedural geometry**, not hand-sculpted or scanned art. Procedural boxes + PBR textures look atmospheric but cannot match the detail of a real immortal-palace model. The Unity branch is built to drop in an AI-generated `.glb` (e.g. from `仙宫.mp4`) and inherit real collision for free.

**Known limitations**
- Three.js branch: collision is a *push-back approximation* — characters cannot pass through pillars, but steep corner approaches may jitter slightly.
- Visual ceiling is bounded by whatever model asset you supply; the engine itself is not the bottleneck.

## 🗺 Roadmap

- [ ] Replace procedural palace with an AI-generated / authored glTF immortal palace
- [ ] Smooth stair-step transition onto the main platform (remove the hard y-jump)
- [ ] Realm progression loop (quests, breakthroughs)
- [ ] Sword-flight combat & world traversal polish
- [ ] Audio: ambient guqin / wind, footstep Foley

## 🚀 Getting Started

**Three.js prototype**
```bash
node server.js          # serves on http://localhost:8000
# open http://localhost:8000/ in a browser
# WASD move · mouse look · F enter sect · 1 sword-flight (元婴) · Shift jog
```

**Unity branch** (in `SectUnity/`)
1. Install **Unity 2022.3 LTS** with the **URP** template.
2. Open `SectUnity/` via Unity Hub.
3. Drop an AI-generated immortal-palace `.glb` into `Assets/Models/`.
4. Follow `SectUnity/README.md` to wire scripts, lighting and the entry trigger.

## 🤝 Contributing

Open an issue or PR — especially if you can contribute **better palace models** or **ink-shader improvements**. This project is meant to be a community ink-wash xianxia sandbox.

## 📄 License

BSD 3-Clause License — see [LICENSE](LICENSE). You may use, modify and redistribute, provided you retain the copyright notice, do not use the project name to endorse/promote without permission, and include the license text.
