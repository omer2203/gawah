<img src="public/logo.svg" width="88" alt="A thumbprint with a river running through its ridges" />

# Gawah گواہ

**Ask the land before you buy it.**

Live: **https://omer2203.github.io/gawah/**

![Gawah showing the Ravi riverbank in Lahore](public/cover.jpg)

## Why

In Pakistan a sale deed is signed in front of two witnesses. In Urdu a witness is a *gawah*.
Neither of them can tell you that the plot used to be a river.

Rivers move. The Ravi at Lahore has shifted by more than a kilometre since the 1980s, and land it left behind looks like any other land on a brochure.
In September 2025 the water came back.

Gawah calls a third witness: the land itself. Satellites have photographed every plot in the country since the 1980s. The photos are public, but reading them takes a specialist. Gawah reads them for you in about 15 seconds, then lets the land say what it saw.

## What it does

1. Search for a scheme, paste coordinates or a Google Maps link, or use your location.
2. Put the thumbprint on the plot.
3. Watch 40 years of real photos play on a 3D block of that land, with the water moving across it.
4. Read the testimony. Every date in it is a link to the photo that proves it.
5. Press **Hear the land speak**. The block moves to each photo as it is mentioned.
6. Tap anywhere on the block to ask that spot. The answer is instant, because the photos are already there.
7. **Show all water** paints everywhere the water has been since the 1980s.
8. **Outline a scheme** and see its size in kanal and how much of it was under water.
9. Share a signed statement with a QR code back to the evidence, or a short video for WhatsApp.

Everything is in English and Urdu.

## How it works

There is no server, no API key and no AI at run time. The whole reading happens in the browser.

| Step | Where |
| --- | --- |
| Find every clear Landsat photo of the plot and pick the best one or two a year, just after the monsoon | `src/engine/archive.js` |
| Tell water from land, pixel by pixel, using green and infrared light (MNDWI, Xu 2006). Skip cloud, and skip mountain shadow using ground slope | `src/engine/water.js` |
| Check against the European Commission's Global Surface Water atlas | `src/engine/atlas.js` |
| Turn measurements into sentences. Each one comes from a number | `src/engine/testimony.js` |
| Film the block as an MP4, on the phone itself | `src/ui/clip.js` |
| Draw the block. Shorelines are stored as distance fields, so a river slides from one course to the next | `src/scene/slab.js` |

The four showcase places are saved in `public/places` by `npm run bake`, so the first screen still works if the archive is down.

## What it cannot tell you

- A pixel is 30 metres wide. Narrow drains and flooded streets do not show.
- It reads one or two photos a year. A flood that came and went between photos can be missed.
- Standing water can be a rice field or a fish farm.
- It does not check ownership or approval. "No water seen" is a good sign, not a guarantee.

## Run it

```
npm install
npm run dev
npm test
```

## The mark

A thumbprint, because that is how a deed is signed. The gap through its ridges is a river. `scripts/logo.mjs` draws it.

## Credits

Landsat Collection 2 by USGS and NASA, served by Microsoft Planetary Computer. Global Surface Water by EC JRC / Google (Pekel et al., 2016). Terrain Tiles on AWS. Photon and OpenStreetMap contributors. Map imagery by Esri, Maxar and Earthstar Geographics. Fonts: Yrsa, Anek Latin and Noto Nastaliq Urdu. Built with three.js, MapLibre and Vite, and with Claude Code.
