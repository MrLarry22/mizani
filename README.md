# Mizani

Mizani finds the cheapest goat feed mix that is still safe and nourishing, and tells you what the scale should read as you weigh it out. *Mizani* is Swahili for a weighing scale.

It runs in the browser on a phone or computer, works without a connection after the first visit, and keeps every record on your own device. There is no server, no account and no build step.

**Live app:** https://mrlarry22.github.io/mizani/

## What it does

| Page | What you get |
| --- | --- |
| **Recipe** | Type this week's prices. Mizani returns the cheapest mix that meets your limits for protein, energy, fibre and calcium balance, in whole percentages, with running scale readings. It also compares that mix with your usual one. |
| **Weigh-in** | Days and packs needed to take one goat to a target weight, whether feeding pays, and a printable feeding card in English and Kiswahili. |
| **Pods** | How many raw mathenge pods to buy so stock lasts until the next harvest. It can read the drought phase and goat price from pasted bulletin text. |
| **Records** | Batches, weigh-ins, sales, pod deliveries and weekly mixes. Batches over 12% moisture are held. Backup, restore and spreadsheet export. |

## How the recipe is worked out

Least-cost feed mixing is a linear programme:

- **Minimise** the cost of the mix.
- **Subject to** minimum protein and energy, maximum fibre, calcium to phosphorus of at least 2 to 1, and a most-allowed share for each ingredient. Mathenge pods are capped at 80%.

`src/lp.js` is a two-phase simplex solver written for this project, using Bland's rule so it cannot cycle. `src/feed.js` turns ingredients into constraints on dry matter, solves them, then searches nearby whole-percentage mixes for the cheapest one that still passes. If nothing passes, it says which limit is out of reach and how far the ingredients can go.

Example, at the starting prices:

| Ingredient | In a 10-kg pack |
| --- | --- |
| Mathenge pod meal | 8.0 kg |
| Maize germ | 1.0 kg |
| Cottonseed cake | 0.7 kg |
| Salt and mineral mix | 0.3 kg |
| **Ingredient cost** | **KSh 161** |

The default protein limit of 11.1% was chosen so that the starting prices return this case-study recipe.

## Run it

```bash
python3 -m http.server 8080   # then open http://localhost:8080
npm test                      # needs Node 20 or newer, no packages to install
```

## Limits

- It does not replace a livestock nutritionist or a laboratory test. Published averages can be far from your own ingredients. Mathenge pods alone ranged from 10.8% to 18.5% protein in Kenyan studies.
- The feeding plan rests on small trials with young Galla goats.
- Energy is an estimate from a 1975 equation applied to the lab analysis. I have not checked it against the original publication.
- The mineral mix figures, and the prices of acacia pods, sunflower cake and limestone, are placeholders. Use the label and your own prices.
- Extra demand in each drought phase is a planning guess.
- It does not send text messages or take payments.

## The case study

Mizani was built for **Maganda Feeds, a fictional company** in a model grant application. The software is real and works. The company, its customers and the example records in `data/example-records.js` are invented.

## Data sources

- Ratemo et al. 2024, [pods meal for weaner Galla goats](https://lrrd.org/lrrd36/5/3666helle.html): pods, maize germ and cottonseed analysis
- Koech et al. 2010, [prosopis pods as goat feed](https://repository.ruforum.org/node/34855): daily amount and growth
- Feedipedia: [mesquite pods](https://www.feedipedia.org/node/12330), [umbrella thorn pods](https://www.feedipedia.org/node/11513), [hominy feed](https://www.feedipedia.org/node/12290), [cottonseed meal](https://www.feedipedia.org/node/16275), [sunflower meal](https://www.feedipedia.org/node/12664), [wheat bran](https://www.feedipedia.org/node/12751)
- Langston University, [urinary tract disease in goats](https://goats.langston.edu/?p=549): calcium to phosphorus ratio
- [Trime Animal Feeds price list](https://www.animalfeeds.co.ke/price-list), Nairobi, 24 November 2026

The Barlow typeface is used under the SIL Open Font License (`fonts/OFL.txt`).
