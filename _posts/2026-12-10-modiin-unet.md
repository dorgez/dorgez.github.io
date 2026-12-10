---
layout: post
title: "Reading a growing city from the air: a hand-built U-Net measures how two decades of building in Modi'in raised the design peak flow"
date: 2026-12-10 00:00:00 +0800
categories: [Machine Learning]
tags: [hydrology, python, code, machine learning]
image: /pictures/modiin-unet/Gemini_Generated_Image_8a5lz98a5lz98a5l.jpeg
description: "When a city replaces soil and shrubs with roofs and pavement, more of each storm runs off, and the drains that were sized for the old surface carry more water than planned."
math: true
---

**Dor Gez**, hydrologist (B.Sc. Water Industry Engineering)
December 2026

## Abstract

When a city replaces soil and shrubs with roofs and pavement, more of each storm runs off, and the
drains that were sized for the old surface carry more water than planned. In the rational method,
the engineer's main lever for this is the runoff coefficient $C$, usually picked by eye from tables. I
trained a U-Net, written from scratch in PyTorch, to label every square metre of an aerial photo as
roof, road, developed ground, water, agriculture, or green and soil. The model learned only from
OpenEarthMap, a public set of hand-labelled aerial images from 75 regions outside Israel, resampled
to the 1 m pixel of the Israeli GovMap orthophoto. On validation tiles from the training regions,
the model used here (three training runs of it averaged) reached a mean intersection-over-union of
0.525 and estimated the impervious share of a tile within 5.2 percentage points on average, against
14.7 for a Random Forest baseline. I then mapped 17.3 km² of Modi'in in eight photo years from 2003
to 2026 and turned each map into $C$, runoff volume and the 5-year design peak flow $Q$. In five partly
overlapping areas built after 2003 (4.15 km² of ground), the impervious share rose from 1–15% to
36–48%, and $Q$ rose by 34–46%. In seventeen areas that were already built, the same calculation swung
by about 12.5% between single years because the photos themselves differ. Large changes such as new
neighbourhoods can be measured this way; city-wide trends of a few percent cannot yet be told apart
from photo noise.

**Keywords:** semantic segmentation, U-Net, impervious surface, runoff coefficient, rational
method, urbanization, aerial imagery

## 1. Introduction

### 1.1 Why the surface matters for drainage

Rain that falls on a roof or a road reaches the drain within minutes. Rain that falls on soil,
grass or a hillside partly soaks in and arrives later or not at all. Arnold and Gibbons (1996)
argued that the share of impervious surface in a catchment is one of the most useful single
numbers for describing how urban land behaves. For drainage design in Israel, that share enters
the calculation through the rational method, which goes back to Kuichling (1889):

$$Q = C\,i\,A \tag{1}$$

where $Q$ is the design peak flow (m³/s), $i$ is the rain intensity for the chosen return period
and duration (m/s), $A$ is the catchment area (m²), and $C$ is the runoff coefficient: the fraction
of the rain that becomes runoff at the peak. The runoff volume of one storm follows the same logic:

$$V = C\,P\,A \tag{2}$$

where $V$ is the runoff volume (m³) and $P$ is the rain depth (m).

$A$ and $i$ come from maps and rainfall statistics. $C$ comes from what covers the ground. A catchment
of red-roofed houses with gardens has a different $C$ from the same area of open hillside, and the
same catchment has a different $C$ before and after a new neighbourhood is built on it.

### 1.2 The problem

In practice the engineer picks $C$ from standard tables according to land use, often from a quick
look at an aerial photo. That works for one catchment on one day. It does not scale to a whole
city, it is hard to repeat the same way twice, and it cannot easily answer a question such as
"how much has $C$ changed since the drainage was designed twenty years ago?"

The aerial photos to answer that question already exist. The Survey of Israel has flown Modi'in
many times since 2003, and GovMap shows those photos year by year. What is missing is a way to
turn a photo into areas of roof, road and soil in square metres, consistently, for every year.

### 1.3 Questions

1. Can a U-Net that never saw an Israeli photo during training map surfaces in Israeli
   orthophotos well enough to compute $C$?
2. How much did Modi'in's growth between 2003 and 2026 change its impervious share, $C$ and design
   peak flow?
3. How can a change on the ground be told apart from a change in the photo (camera, season, sun,
   haze)?

### 1.4 The approach in one picture

Figure 1 shows the whole chain. A model learns to read land cover from labelled photos of other
countries (row 1). It then maps Modi'in in every photo year (row 2). The maps become areas, $C$,
runoff volume and peak flow (row 3), and the results are checked against ground that did not
change, building outlines and facts I know about the city (row 4).

![Figure 1](/pictures/modiin-unet/fig01_pipeline.webp)
*Figure 1. The pipeline, from an aerial photo to a design peak flow. Row 1 teaches the model on
open data. Row 2 runs it on GovMap photos of Modi'in. Row 3 turns the class maps into hydrology.
Row 4 checks the results without Israeli hand labels.*

## 2. Background in plain words

### 2.1 What a pixel is

A digital aerial photo is a grid of small squares called pixels. Each pixel holds three numbers:
how much red, green and blue light came from that patch of ground. The ground size of one pixel
is the photo's resolution. In the GovMap exports used here, one pixel is about 1 m × 1 m, so one
pixel is 1 m² of ground.

That makes the step from a map to an area simple. If the model labels every pixel with a class,
the area of a class is the number of its pixels times the area of one pixel:

$$A_k = N_k\,a \tag{3}$$

where $A_k$ is the area of class $k$ (m²), $N_k$ is the number of its pixels and $a$ is the area of
one pixel, 1 m² here. A roof of 150 pixels at 1 m is 150 m². Figure 2 shows this on one tile.

![Figure 2](/pictures/modiin-unet/fig02_pixel.webp)
*Figure 2. What a pixel is. Left: a 1 m validation tile from Las Vegas (OpenEarthMap). Second
panel: a 24 m × 24 m zoom, where every square is one pixel and 1 m² of ground. Third: the hand
label, one class per pixel, which is what the model learns from. Right: the answer of the model
used for Modi'in on the same pixels. Counting its pixels gives the areas in m² directly.*

At 1 m a single pixel is coarse: a car is a few pixels, and a narrow path is one pixel wide or
less. That limits how fine a detail the model can see, and it is the reason the whole project runs
at 1 m (section 3.4).

### 2.2 The six classes

OpenEarthMap labels eight classes. I merged them into six that matter for runoff (Table 1). Water
is left out of $C$, since rain on a pool or pond does not become runoff from the land.

*Table 1. Classes and the runoff coefficients used, chosen by the author (section 5.3).*

| Class | Merged from OpenEarthMap | Surface | $C$ (range) |
|---|---|---|---|
| roof | building | impervious | 1.0 (0.83 to 1.0) |
| road | road | impervious | 0.8 |
| developed | developed space | cement or compacted dirt | 0.7 (0.6 to 0.8) |
| water | water | left out of $C$ | none |
| agriculture | agriculture land | pervious | 0.5 (0.3 to 0.7) |
| green & soil | tree, rangeland, bareland | pervious | 0.35 (0.3 to 0.35) |

"Developed" needs a word of warning. OpenEarthMap's "developed space" covers plazas, parking lots
and yards, but in many regions (Lima and Khartoum, for example) it also covers unpaved, compacted
dirt. The class is therefore called developed, not paved, and its $C$ has a wide range. The weighted
$C$ of an area is the area-weighted mean of the class values:

$$C = \frac{\sum_k A_k\,C_k}{A_\text{land}}, \qquad A_\text{land} = \sum_k A_k \tag{4}$$

where the sums run over the five land classes $k$, $C_k$ is the value of class $k$ in Table 1, and
$A_\text{land}$ is the area without water. $A_\text{land}$ is also the $A$ of Equations (1) and (2),
so water adds no flow. Table 4 in section 4.2 works through Equation (4) for one area. $C$, $V$ and
$Q$ can also be given as a range, computed with every class at its own lowest or highest $C_k$ in
Table 1 (road has one value, 0.8, so it adds no range). Section 4.1, Table 4 and Figure 14 show
these ranges; the other tables give the central values only.

In this article the impervious share means roof + road + developed. It therefore includes compacted
ground such as building sites, which is not fully sealed. The share only describes the maps: $C$, $V$
and $Q$ do not use it, and they give developed its own $C$ of 0.7 (0.6 to 0.8), so the flow numbers
treat compacted dirt as partly sealed, not as pavement.

### 2.3 What a U-Net is

A U-Net (Ronneberger et al., 2015) is a neural network built for exactly this job: give it a
picture, and it returns a class for every pixel. Figure 3 shows its shape, which looks like the
letter U.

![Figure 3](/pictures/modiin-unet/fig03_unet.webp)
*Figure 3. The U-Net used here, written by hand in PyTorch. Blue blocks: the
encoder, which shrinks the picture four times. Yellow: the bottleneck. Orange: the decoder, which
grows it back. Dashed arrows: skip connections.*

The building block is a **filter**: a small 3 × 3 window of numbers that slides over the image.
At each position it multiplies the 9 pixels under it by its numbers and adds them up. One filter
may respond to an edge, another to a patch of green, another to a straight dark line. The network
does not get these filters from me; it learns all of their numbers from examples. This U-Net has
7,763,206 such numbers, called weights.

The left side of the U, the **encoder**, applies two layers of filters and then halves the picture,
four times: 256 × 256 pixels become 128, 64, 32 and finally 16 × 16. Each halving lets the next
filters see a larger piece of ground. By the bottom of the U, every cell sees about
140 m × 140 m. That is the kind of view a person uses to say "this grey rectangle is a roof,
because it sits in a row of similar shapes with yards around them and a street beside them." The
encoder learns *what* is in the picture.

Shrinking the picture throws away exact positions. The right side, the **decoder**, doubles the
size four times to get back to 256 × 256. At each step, a **skip connection** copies the sharp,
full-size map from the matching encoder level across the U. The decoder joins the "what" from
below with the "where" from the skip. Without the skips, roof edges would be blurred and thin
roads would vanish.

The last layer gives six scores for every pixel, one per class. The highest score wins, and the
result is the class map.

The baseline I compared against is a Random Forest (Breiman, 2001). It also labels each pixel, but
it looks only at the pixel's own colour and a few texture numbers from a small window around it.
It has no wider view, which is the main difference that the results below measure.

## 3. Data and method

### 3.1 Overview

This section follows the four rows of Figure 1. Row 1, teaching the model, takes three sections:
the training data (3.2), the training itself (3.3) and the experiments that chose the final model
(3.4). Row 2, mapping Modi'in, is section 3.5; row 3, the hydrology, is 3.6; and row 4, the
checks, is 3.7.

### 3.2 Training data: OpenEarthMap

OpenEarthMap (Xia et al., 2023) has 5,000 aerial and satellite images from 97 regions in 44
countries, each pixel labelled by hand in eight land-cover classes, at 0.25 to 0.5 m per pixel.
The images of 22 regions have to be obtained separately, so 75 regions were usable. None is in
Israel. The official test labels are not public, so I used the official validation files (384) as
my closed test set, which I have not scored yet. I split the official training files by region
into 1,969 training tiles and 334 validation tiles, so that every region appears in both.

The classes are very unequal (Figure 4): green & soil covers 41.4% of the training pixels,
developed 18.9%, roof 17.3%, agriculture 12.4%, road 6.8% and water only 3.3%. A model that never
predicts water loses little accuracy, which is why the loss function matters (section 3.4).

![Figure 4](/pictures/modiin-unet/fig04_class_share.webp)
*Figure 4. Share of each class in the training pixels.*

GovMap exports are about 1 m per pixel. I resampled every OpenEarthMap tile to 1 m before
training (section 3.4 shows why).

### 3.3 Teaching the model

Training repeats one step thousands of times (Figure 5).

![Figure 5](/pictures/modiin-unet/fig05_training_step.webp)
*Figure 5. One training step. The loop on the right runs 3,690 times in a 30-epoch run.*

1. From each training tile, take a random crop of 256 × 256 pixels (256 m × 256 m at 1 m)
   together with its label.
2. Flip and rotate the crop at random. An aerial photo has no "up", so all eight flips and turns
   are valid views of the same ground. In the final model, half the crops are also blurred and get
   a little noise (Figure 6), for reasons explained in section 3.4.
3. Run the crop through the U-Net, which returns six scores per pixel. These become six
   probabilities that add up to one.
4. Measure how wrong the answer is: the loss. Cross-entropy charges every pixel $-\ln p$, where $p$
   is the probability the model gave to the true class, so $p = 0.9$ costs 0.11 and $p = 0.1$ costs
   2.30. Over the $N$ labelled pixels of a batch:

   $$L_\text{CE} = -\frac{1}{N}\sum_{n=1}^{N} \ln p_n \tag{5}$$

   Dice loss (Milletari et al., 2016) measures the overlap between the predicted and true area of
   each class and counts every class equally, so water weighs as much as green & soil:

   $$L_\text{Dice} = 1 - \frac{1}{6}\sum_{k=1}^{6} \frac{2\sum_n p_{n,k}\,t_{n,k} + 1}{\sum_n p_{n,k} + \sum_n t_{n,k} + 1} \tag{6}$$

   where $p_{n,k}$ is the probability the model gives pixel $n$ for class $k$, $t_{n,k}$ is 1 if
   $k$ is the true class of pixel $n$ and 0 otherwise, and the 1s keep the fraction defined for a
   class that is absent from the batch. The loss used here is the sum of the two:

   $$L = L_\text{CE} + L_\text{Dice} \tag{7}$$

5. Backpropagation works out, for each of the 7.8 million weights, in which direction a small
   change would lower the loss.
6. The AdamW optimizer (Loshchilov & Hutter, 2019) moves every weight a small step in that
   direction. The step size starts at 0.001 and falls smoothly to zero over the run.

The crops go through in batches of 16. One pass over all 1,969 tiles is an epoch of 123 batches,
and 30 epochs make 3,690 updates. Every five epochs the model is scored on the 334 validation
tiles, which it never trains on, and the best version is saved. A 30-epoch run takes about 16 to
21 minutes on a GTX 1070 Ti graphics card.

![Figure 6](/pictures/modiin-unet/fig06_blur_examples.webp)
*Figure 6. Blur and noise augmentation: one training crop (left) and random softened versions of
it, as the model sees them during training.*

Figure 7 shows the learning itself. The training loss falls quickly in the first ten epochs and
then slowly. The validation score climbs with it. Every 30-epoch run reached its best score at its
last epoch, so the models were still improving when training stopped.

![Figure 7](/pictures/modiin-unet/fig07_learning_curves.webp)
*Figure 7. How the model learned (OpenEarthMap at 1 m, seed 42). Left: training loss for every
epoch. Middle: validation mIoU every five epochs; the dotted line is the Random Forest. Right:
validation IoU of the water class.*

### 3.4 Experiments: what was changed, one thing at a time

I scored each model on the same validation tiles with two kinds of number. Intersection over
union (IoU) of a class is the overlap between the predicted and true pixels of that class,
divided by their union, and mIoU is the mean over the six classes:

$$\text{IoU}_k = \frac{\lvert \hat{S}_k \cap S_k \rvert}{\lvert \hat{S}_k \cup S_k \rvert} \tag{8}$$

$$\text{mIoU} = \frac{1}{6}\sum_{k=1}^{6} \text{IoU}_k \tag{9}$$

where $\hat{S}_k$ is the set of validation pixels predicted as class $k$ and $S_k$ the set labelled
as class $k$. The impervious-share error is the one that matters for $C$: for every tile, how many
percentage points the predicted share of roof, road and developed differs from the true share,
averaged over the tiles:

$$E_\text{imp} = \frac{1}{T}\sum_{t=1}^{T} \left\lvert \hat{f}_t - f_t \right\rvert \tag{10}$$

where $f_t$ is the true impervious share of tile $t$ in percent, $\hat{f}_t$ is the predicted one,
and $T$ is the number of tiles (334). Because the score of a neural network depends on its random
start, the main runs were repeated with three seeds.

![Figure 8](/pictures/modiin-unet/fig08_models.webp)
*Figure 8. Every model on the 334 validation tiles. Left: mIoU with the spread over three seeds.
Right: the impervious-share error in percentage points. The top group is scored at the native
0.25 to 0.5 m resolution, the bottom group at 1 m. Orange: the three blurred seeds averaged into
one model, the model used for Modi'in.*

**The baseline.** The Random Forest reached mIoU 0.287 and missed the impervious share by 14.7
points on average, with a bias of +7.4 points: it called too much of every tile impervious, mostly
by labelling dark pixels and shadows as road (16.8% predicted against 6.5% true). Its maps are
salt-and-pepper noise (Figure 9).

![Figure 9](/pictures/modiin-unet/fig09_rf_vs_unet.webp)
*Figure 9. Four validation tiles (OpenEarthMap): photo, hand label, Random Forest, and the first
U-Net. The forest decides pixel by pixel; the U-Net sees whole buildings and streets.*

**The first U-Net** (plain cross-entropy) reached 0.412 ± 0.019 over three seeds and cut the
impervious-share error to 6.1 points. Roads were its weak point: 40% of road pixels became
developed, since both are grey and flat.

**The loss.** Weighting rare classes more in the cross-entropy found more road (road IoU 0.33
against 0.22), but it pushed the impervious share up by 2.7 points on average, which would inflate
$C$. Cross-entropy plus Dice gave the best mIoU (0.435 ± 0.010) with no loss in impervious accuracy,
so it became the default. This was the first sign that a better segmentation score and a better $C$
are different targets.

**The resolution.** A model trained at the sharp native resolution fell from 0.440 to 0.368 when
it was given the same tiles at 1 m. A model trained at 1 m reached 0.524 ± 0.003 and an
impervious-share error of 4.9 points. The model has to be trained at the pixel size of the photos
it will read.

**Old photos.** The 2003 GovMap photo is about half as sharp as the 2026 one. I tested three fixes
on a Modi'in neighbourhood that has not changed since 2003 (Figure 10). This is a consistency check
between years: it grades each model's 2003 roofs against the same model's 2026 map, so it shows
whether a model sees the same roofs in an old and a new photo, not whether those roofs are right.
Without any fix the model found only 51 to 67% of its 2026 roofs in the 2003 photo. Colour jitter
during training made this worse (42%), and matching each photo's colours to the training data helped
little (59%). Blur and noise during training raised it to 85% for all three seeds, at a small cost
on validation: mIoU 0.512 ± 0.005 and an impervious-share error of 5.3 points (the mean and spread
of the three seeds), against 0.524 ± 0.003 and 4.9 points without blur.

![Figure 10](/pictures/modiin-unet/fig10_old_photo_check.webp)
*Figure 10. Consistency check between years on the first Modi'in neighbourhood, built before 2003.
Left: share of each model's 2026 roofs that it also finds in the 2003 photo (2 m tolerance).
Right: the change in impervious share between the two photos, which should be zero. One dot per
model; orange: the three blurred seeds averaged, the model used for Modi'in. Imagery: GovMap, Survey of Israel.*

Figure 10 also shows a limit. Seed 42 of the blurred model gave almost the same impervious share in
both years (+0.1 points). Seeds 43 and 44 found the same 85% of the roofs but drew them too large in
2003 and drifted by about 5 points. On validation tiles the three seeds differ by 0.005 mIoU; on
GovMap photos they differ much more. So that the luck of one seed does not decide the maps, the
model used for everything that follows is the average of the three blurred seeds: each pixel gets
the mean of their class probabilities. On validation its mIoU of 0.525 is higher than that of any
single seed (0.508 to 0.518), and its impervious-share error of 5.2 points lies within theirs (5.0
to 5.5). On the old-photo check it finds 86% of the roofs and drifts by +3.2 points. Against an
independent truth, the OpenStreetMap building outlines of the same neighbourhood, it finds 96% of
the outline area in 2003 and 95% in 2026 (2 m tolerance).

**Training longer.** Since the 30-epoch model was still improving, I trained the same model for
80 epochs (run A). Its validation mIoU rose to 0.587, mostly because it learned to find water
(water IoU from 0.43 to 0.59, Figure 7). On the 2026 Modi'in photo it mapped 540,100 m² of water.
Modi'in has about 14,000 m² of open water. Run A took blue-tinted roofs and shadowed hillside for
water. A second run that also varied brightness and contrast (run B) did no better (255,900 m²).
I kept the 30-epoch models because of what I know about the city's water, although every
validation number favoured run A.

### 3.5 From the model to the city

I exported 235 photos of Modi'in by hand from GovMap, at a scale of 1:4,000. The study uses 232 of
them: 29 areas of the city in eight years (2003, 2006, 2013, 2021, 2022, 2023, 2025 and 2026).
Three extra years of the first neighbourhood (2004, 2005 and 2008) were left out: their photos are
even less sharp than the 2003 one, and the 2004 and 2005 exports turned out to be the same picture.
The 29 areas differ in size and partly overlap (section 4.2 shows them on a map). In this article
"the whole city" means the ground they cover, not the municipal boundary.

A world file places each photo on the Israeli Transverse Mercator grid (EPSG:2039). GovMap's
footer, date box and logo are masked, and the photo is resampled to one shared 1 m grid. The model
reads it in overlapping 512 × 512 windows. Every window goes through all three seeds and their class
probabilities are averaged; where windows overlap, their probabilities are averaged too, so the
window edges leave no seams. The photos of each year are then joined into one city map, in which
each metre is counted once, from the photo where it lies furthest from the edge. 17.27 km² of the
city are mapped in all eight years; all city-wide numbers below use this same ground.

### 3.6 From the map to the water

For each year and each area, the class areas give $C$, $V$ and $Q$ through Equations (4), (2) and
(1). The design storm, from the Israel Planning Administration (Minhal HaTichnun), is a 5-year,
60-minute rain with a depth of $P = 25$ mm, so its intensity is 25 mm/h. In the SI units of
Equation (1):

$$i = 25\ \text{mm/h} = \frac{25 \times 10^{-3}\ \text{m}}{3600\ \text{s}} = 6.94 \times 10^{-6}\ \text{m/s} \tag{11}$$

Sixty minutes is longer than the likely time of concentration of areas of 0.4 to 1.4 km², so the
absolute values of $Q$ here are low. The percentage changes between years do not depend on $i$,
because the same storm is used in every year. The rational method is meant for small catchments, so
I report $Q$ mainly for the 29 areas of 0.4 to 1.4 km² each, and treat the whole-city $Q$ only as an
indicator.

### 3.7 Checking without Israeli labels

There are no hand-labelled Israeli tiles in this study, so the results were checked in three
other ways:

- Stable ground: seventeen areas were already built by 2003 (impervious share at least 35% in
  2003). Their real change since then is small but not zero, because infill still happens, so a
  large swing in their numbers between single years comes mostly from the photos. They are the
  control for the growth signal.
- OpenStreetMap footprints: 6,199 building outlines (© OpenStreetMap contributors, ODbL)
  were laid over the maps to check the roofs.
- Local facts: the known area of open water in the city.

## 4. Results

### 4.1 Modi'in in 2003 and 2026

![Figure 11](/pictures/modiin-unet/fig11_then_vs_now.webp)
*Figure 11. Modi'in in 2003 and 2026 on the ground mapped in every year: GovMap orthophotos (top)
and the predicted classes (bottom). Imagery: GovMap, Survey of Israel.*

Figure 11 shows the city as the model sees it. In 2003 the west of the map is open hillside and
earthworks; by 2026 it is covered by neighbourhoods. On the 17.27 km² mapped in every year, the
2003 map has an impervious share of 29.6% and $C = 0.49$ (0.42 to 0.51). For one 25 mm design storm
on this ground this gives $V = 207{,}200$ m³ and $Q = 57.5$ m³/s. The 2026 map has an impervious
share of 38.1% and $C = 0.53$ (0.45 to 0.56), which gives $V = 229{,}700$ m³ and $Q = 63.8$ m³/s.
Section 4.3 looks at the change between the two years and at how much of it comes from the photos.

*Table 2. Land cover of the same ground in 2026.*

| Class | Share | Area |
|---|---|---|
| roof | 14.1% | 2.44 km² |
| road | 3.9% | 0.67 km² |
| developed | 20.1% | 3.46 km² |
| water | 0.1% | 0.02 km² |
| agriculture | 2.0% | 0.34 km² |
| green & soil | 59.9% | 10.34 km² |

### 4.2 Growth and flow in the new neighbourhoods

Five areas were empty or almost empty in 2003 and are built today. Figure 12 shows where they are.

![Figure 12](/pictures/modiin-unet/fig12_locations_map.webp)
*Figure 12. The 29 study areas over the model's land-cover maps of 2003 (left) and 2026 (right).
Each outline is the ground an area was measured on in every year. Violet: the five areas built
after 2003 (Table 3). Solid grey: the seventeen areas already built by 2003. Dashed: seven areas
partly built in 2003, left out of Table 3. Only the areas named in the text are labelled. Imagery: GovMap, Survey of Israel.*

The areas overlap. Areas 1.5 and 1.6 share 0.41 km², about 45% of each; area 1.23 shares 21% of its
ground with 1.24, and a quarter of 1.28 lies inside 1.23. The five new areas add up to 4.97 km² but
cover 4.15 km² of ground, and the seventeen already-built areas add up to 16.05 km² but cover
10.33 km². Each area's numbers are correct for its own ground. Where two areas share streets,
though, their results are partly the same measurement, so the similar results of 1.5 and 1.6 are
not two independent confirmations.

Figure 13 compares each new area with its own ground in 2003 and with the mean of the five photos
from 2021 to 2026. Averaging five photos damps the year-to-year noise described in section 4.3.

![Figure 13](/pictures/modiin-unet/fig13_growth_and_flow.webp)
*Figure 13. The five areas built after 2003 (violet) and the mean of the seventeen areas
that were already built (grey). Left: impervious share in 2003 and in 2021 to 2026. Right: change
in the 5-year design peak flow. The grey band is the photo noise on already-built ground. Imagery: GovMap, Survey of Israel.*

*Table 3. The five areas built after 2003, 2003 against the mean of 2021 to 2026.*

| Area | Size | Impervious | $C$ | $Q$, m³/s | Change in $Q$ | $V$ per 25 mm storm, m³ |
|---|---|---|---|---|---|---|
| 1.5 | 0.90 km² | 15% → 48% | 0.41 → 0.58 | 2.48 → 3.61 | +46% | 8,930 → 13,000 |
| 1.6 | 0.91 km² | 8% → 43% | 0.39 → 0.56 | 2.43 → 3.53 | +45% | 8,740 → 12,700 |
| 1.24 | 1.32 km² | 5% → 39% | 0.37 → 0.51 | 3.35 → 4.69 | +40% | 12,050 → 16,870 |
| 1.23 | 1.34 km² | 1% → 36% | 0.36 → 0.49 | 3.31 → 4.58 | +38% | 11,930 → 16,490 |
| 1.28 | 0.49 km² | 9% → 42% | 0.39 → 0.52 | 1.32 → 1.77 | +34% | 4,760 → 6,370 |

Each of these areas went from under a fifth impervious to over a third, and its design
peak flow rose by 34 to 46%. Over the same comparison (2003 against the mean of 2021 to 2026), the
design peak flow of the seventeen already-built areas rose by 6% on average, which is within their
photo noise. Two of them, 1.16 and 1.20, were building sites in 2003 that the rule counted as built
(mostly compacted earth, with 4% and 10% roof); without them the rise is 3%.

Table 4 follows one area through the whole calculation, so that each number can be checked by
hand.

*Table 4. Worked example, area 1.5, single photos of 2003 and 2026.*

| | 2003 | 2026 |
|---|---|---|
| roof | 13,943 m² | 173,162 m² |
| road | 9,431 m² | 32,453 m² |
| developed | 107,170 m² | 206,612 m² |
| agriculture | 59 m² | 112 m² |
| green & soil | 744,480 m² | 485,224 m² |
| land area $A_\text{land}$ (water left out) | 875,083 m² | 897,563 m² |
| $\sum_k A_k\,C_k$ | 357,104 m² | 513,637 m² |
| $C = \sum_k A_k\,C_k \,/\, A_\text{land}$, Equation (4) | 0.408 (0.351 to 0.420) | 0.572 (0.489 to 0.595) |
| $V = C \times 0.025\ \text{m} \times A_\text{land}$, Equation (2) | 8,928 m³ | 12,841 m³ |
| $Q = C \times 6.94 \times 10^{-6}\ \text{m/s} \times A_\text{land}$, Equation (1) | 2.48 m³/s | 3.57 m³/s |

About twelve times more roof and three and a half times more road replaced about 260,000 m² of
green and soil. $C$ rose by 0.16, and with the same storm the peak flow rose by 44%.

The maps also show how a neighbourhood is built. In 2021, areas 1.23, 1.24 and 1.28 were building
sites: 34 to 39% of their ground was "developed", mostly compacted earth, and only 2 to 4% was roof.
By 2026, developed had fallen to 18 to 24% and roof had risen to 8 to 10% as buildings and gardens
were finished. Their impervious share therefore peaked during construction and then fell a little.
Compacted building sites do shed a lot of water, but the model cannot tell compacted dirt from
pavement, so $C$ is least certain in those years.

### 4.3 The city as a whole, and the noise from the photos

![Figure 14](/pictures/modiin-unet/fig14_city_series.webp)
*Figure 14. The same 17.27 km² in every photo year: impervious share, weighted $C$, design peak flow
$Q$ (shaded: the range from the class $C$ limits) and mean photo brightness. Imagery: GovMap, Survey of Israel.*

*Table 5. The same 17.27 km² in each photo year.*

| Year | Impervious | $C$ | $Q$, m³/s | Roof, km² | Water in the map, km² | Photo brightness (0 to 255) |
|---|---|---|---|---|---|---|
| 2003 | 29.6% | 0.488 | 57.5 | 1.64 | 0.295 | 142 |
| 2006 | 30.2% | 0.485 | 58.2 | 1.18 | 0.009 | 123 |
| 2013 | 33.1% | 0.516 | 61.5 | 2.18 | 0.086 | 99 |
| 2021 | 45.2% | 0.567 | 67.9 | 2.77 | 0.019 | 106 |
| 2022 | 35.4% | 0.508 | 60.9 | 1.52 | 0.020 | 133 |
| 2023 | 41.1% | 0.537 | 64.4 | 1.94 | 0.011 | 125 |
| 2025 | 44.7% | 0.560 | 66.7 | 2.62 | 0.124 | 107 |
| 2026 | 38.1% | 0.533 | 63.8 | 2.44 | 0.017 | 100 |

The long-term direction is up: from 2003 to 2026 the impervious share rose from 29.6% to 38.1%, $C$
from 0.49 to 0.53, and $Q$ by 10.9%, from 57.5 to 63.8 m³/s. About 0.7 m³/s of that rise comes from a
mistake in the 2003 map. In 2003 the model called 0.28 km² more of this ground "water" than in 2026,
although the city has only about 0.014 km² of open water (Table 5 lists the model's water for every
year), and water adds no flow. That ground therefore counts zero in 2003 and counts as land in 2026.
The other 5.6 m³/s is the surface change the model saw, mostly new roofs (3.6 m³/s) and more
developed ground (1.9 m³/s), each counted against the green and soil it replaced. The line also
zig-zags, and Figure 15 shows why.

![Figure 15](/pictures/modiin-unet/fig15_noise_vs_change.webp)
*Figure 15. Impervious share of each area over the years. Grey: the seventeen areas already built
by 2003 (thin lines) and their mean (thick). Violet: the five areas built after 2003. Imagery: GovMap, Survey of Israel.*

The seventeen already-built areas move up and down together. From 2021 to 2022 all seventeen
fell, by 10.8 points on average; from 2025 to 2026 all seventeen fell again, by 7.6 points.
Seventeen real neighbourhoods do not lose a fifth of their pavement in one year. When they all move
at once, the cause is that year's photo. Over 2021 to 2026, the impervious share of an
already-built area swings on average by 12.5 points between its highest and lowest year, and its $Q$
by 12.5% of its mean. The two averages match by chance; for single areas the swings run from 6 to
21 points and from 7 to 17%.

Two photo effects drive this, and Figure 16 shows both on one block of houses that did not change.
Brightness swaps roof and developed: in the bright photos of 2006 and 2022, light roofs blend into
light paving (in Figure 16 the roof share falls from 29% in 2021 to 8% in 2022), and photo
brightness and mapped roof area correlate at $r = -0.76$ across the years after 2003. Both classes
are impervious, so this moves the roof area much more than $C$. The swing in $C$ comes mostly from the
second effect, paving called green & soil: in the dark, low-sun 2026 photo, long shadows over
streets and paving are called green & soil (the flipped pixels are dark but not green), and in the
hazy 2022 photo, pale paving and dirt are called green & soil as well.

![Figure 16](/pictures/modiin-unet/fig16_side_by_side.webp)
*Figure 16. A 250 m × 250 m block of houses in area 1.4, built before 2003, in 2021, 2022, 2025 and
2026: photos, predicted classes and OpenStreetMap outlines. The photos show no construction, but
the mapped impervious share goes 61%, 34%, 66%, 34%. The ground did not change; the photos did
(haze in 2022, long shadows in 2026), and the model's map changed with them. This is what the
article calls photo noise. The window was chosen by a rule: the largest
impervious drop from 2025 to 2026 among windows whose maps differ by less than 10 points between
2021 and 2025, two photos of equal brightness, which leaves out windows with construction.
Imagery: GovMap, Survey of Israel.*

This gives a rule of thumb for these photos: a change between two single years smaller than about
12.5 points of impervious share or 12.5% of $Q$ may be photo noise. The new neighbourhoods (more
than 30 points and 34 to 46% of $Q$) are well above it. The city-wide rise of 8.5 points and 10.9% is
in the right direction but no larger than the noise.

### 4.4 Roofs against OpenStreetMap

On the same ground in 2026, the predicted roof area is 2.44 km² against 2.28 km² of OpenStreetMap
footprints, 7% more. Within a 2 m tolerance, which allows for tall roofs that lean in the photo and
for hand-drawn outlines, 83% of the footprint area is found as roof. The total is close, but about
one building metre in six is still missed, mostly as developed (flat, light roofs look like
paving). The photo year matters here too: across the eight photo years, against the same
footprints, the predicted roof area of the already-built areas ranges from 0.63 of the OSM area in
hazy 2006 to 1.29 in dark 2021.

## 5. Discussion

### 5.1 What this means for drainage

The new areas show how much building on open ground can raise $C$ and $Q$: for the same storm, their
design peak flow rose by about 40% (34 to 46%). This is a general illustration of the size of the
effect, not a statement about Modi'in's drainage network, which this study did not look at. A real
design would start from the planned land use of the catchment, not from the surface seen in one
photo. The construction years can also be the years of highest runoff, because compacted earth
covers the ground before roofs and gardens do.

These rises come from $C$ alone. Every year uses the same design storm, 25 mm/h over 60 minutes. In
a real catchment, building also shortens the time of concentration: water runs off roofs and roads
and through pipes faster than over soil, so it reaches the outlet sooner. In the rational method the
design storm lasts as long as the time of concentration, and a shorter storm on the same IDF curve
has a higher intensity $i$. Building therefore raises $Q$ in Equation (1) through both $C$ and $i$.
Because this study keeps $i$ fixed, the rises it reports for the new neighbourhoods are likely
smaller than the full effect of building on them. Estimating the time of concentration for each area
and year needs flow lengths and slopes from a terrain model, which this study did not include.

For the city as a whole, or for areas that were already built, the method is not yet precise
enough. Their real changes are a few percent, and differences between photo flights are larger
than that.

### 5.2 A better score is not always a better map

The model was chosen three times on grounds that a benchmark could not provide. The loss that
found the most road (weighted cross-entropy) would have pushed $C$ up. The colour augmentation that
was expected to help old photos made them worse. And the 80-epoch model, the best on every
validation number, mapped almost forty times more water in Modi'in than the city has. In each case the
decision came from what the map would do to $C$, or from a fact about the city that I know as a
local hydrologist.

### 5.3 Limitations

- Modi'in is a development city, not an independent test. No Israeli pixel or label was used in
  training, but Modi'in photos shaped three choices: the blur strength (from the sharpness of the
  2003 photo), blur over colour jitter (the old-photo check), and the 30-epoch model over run A
  (the known water area). The Modi'in results show how the model behaves on Israeli photos; they
  are likely somewhat optimistic as a measure of accuracy.
- There are no Israeli hand labels. Roofs are checked against OpenStreetMap; road, developed,
  agriculture and green & soil are not checked against any truth in Israel.
- Developed mixes pavement and compacted dirt. Its $C$ range (0.6 to 0.8) carries this uncertainty,
  and it matters most on building sites.
- The $C$ value of each class is my own choice as a hydrologist, and the design storm comes from the
  Israel Planning Administration (Minhal HaTichnun). Absolute $C$, $V$ and $Q$ depend on these values;
  the changes between years depend on them much less.
- The Modi'in maps come from the average of three model seeds. On GovMap photos single seeds
  disagree much more than on the validation tiles (section 3.4); averaging removes the luck of one
  seed, but not the photo noise, which all three share.
- A photo cannot see under trees or shadows, and touching buildings merge into one roof area. The
  rational method also assumes a small catchment, so the whole-city $Q$ is an indicator only.
- The closed test set and a test on unseen regions (training on some countries and scoring on
  others) have not been run yet.

### 5.4 Next steps

Averaging the three seeds did not shrink the swing on stable ground (12.5% of $Q$, against 11.5% with
seed 42 alone), so the photo noise does not come from one model's luck. The most useful next step is
therefore to make the photo years comparable, for example by matching brightness between years at
prediction time, or by correcting each year by the shift that the stable areas show in that year,
and then checking whether the swing on stable ground shrinks. A test on whole held-out regions of
OpenEarthMap would measure how well the model moves to places it has never seen, and the closed test
set should be scored once for the final model.

## 6. Conclusion

A U-Net written from scratch and trained only on public images from other countries can turn GovMap
orthophotos into a land-cover map with an area for each class, and from there into $C$, runoff volume
and a design peak flow. In Modi'in, five partly overlapping areas built after 2003 went from mostly
open ground to 36 to 48% impervious, and their 5-year design peak flow rose by 34 to 46%, about
three times the year-to-year swing of the photos. Changes of that size can be measured from the
photos GovMap already has. Smaller, city-wide changes need the photo years made more comparable
first, and every multi-year claim needs a stable control area to show how large the photo noise is.

## Statements

**Data availability.** OpenEarthMap is available from Zenodo (record 7223446) under the licence of
each source region. OpenStreetMap data are © OpenStreetMap contributors under the ODbL.
Orthophotos of Modi'in: GovMap, Survey of Israel; they were exported by hand from GovMap, are used
with permission and are not redistributed. Code, configurations and run logs are in the project
repository; the GovMap imagery is not.

**Licensing and permission.** GovMap approved the use of its orthophotos for this work on
9 December 2026, on condition that the data source is credited. Every figure made from them
carries that credit.

**Use of AI tools.** The code and a first draft of this text were written with the help of an AI
assistant (Claude, Anthropic). The author chose the questions, the classes, the runoff
coefficients and the design storm, checked the results against local knowledge of Modi'in, and is
responsible for the content.

## References

Arnold, C. L., Jr., & Gibbons, C. J. (1996). Impervious surface coverage: The emergence of a key
environmental indicator. *Journal of the American Planning Association, 62*(2), 243–258.
https://doi.org/10.1080/01944369608975688

Breiman, L. (2001). Random forests. *Machine Learning, 45*(1), 5–32.
https://doi.org/10.1023/A:1010933404324

Kuichling, E. (1889). The relation between the rainfall and the discharge of sewers in populous
districts. *Transactions of the American Society of Civil Engineers, 20*(1), 1–56.
https://doi.org/10.1061/TACEAT.0000694

Loshchilov, I., & Hutter, F. (2019). Decoupled weight decay regularization. *International
Conference on Learning Representations (ICLR 2019)*. https://doi.org/10.48550/arXiv.1711.05101

Milletari, F., Navab, N., & Ahmadi, S.-A. (2016). V-Net: Fully convolutional neural networks for
volumetric medical image segmentation. In *2016 Fourth International Conference on 3D Vision
(3DV)* (pp. 565–571). IEEE. https://doi.org/10.1109/3DV.2016.79

Ronneberger, O., Fischer, P., & Brox, T. (2015). U-Net: Convolutional networks for biomedical
image segmentation. In *Medical Image Computing and Computer-Assisted Intervention (MICCAI 2015)*
(Lecture Notes in Computer Science, Vol. 9351, pp. 234–241). Springer.
https://doi.org/10.1007/978-3-319-24574-4_28

Xia, J., Yokoya, N., Adriano, B., & Broni-Bediako, C. (2023). OpenEarthMap: A benchmark dataset
for global high-resolution land cover mapping. In *Proceedings of the IEEE/CVF Winter Conference on
Applications of Computer Vision (WACV)* (pp. 6254–6264). https://doi.org/10.48550/arXiv.2210.10732

## Appendix: where each number comes from

| Item | File |
|---|---|
| Validation metrics of every run | `reports/results.csv`, `outputs/runs/<run>/`; the three-seed average: `scripts/evaluate_ensemble.py`, `outputs/runs/20261209-185312_unet_1m_blur_ens3/` |
| Old-photo check (Figure 10) | `scripts/article_figures.py`, from the maps in `outputs/israel/1st_*`, `outputs/israel/seeds/` and `outputs/israel/city_ens3/` |
| City maps, C, V and Q per year and area | `outputs/israel/city_ens3/summary.csv`, `locations_same_ground.csv` (made by `scripts/city_map.py` with the three seeds, listed in `run_info.yaml`) |
| Roofs against OpenStreetMap | `outputs/israel/city_ens3/osm_check/` |
| Every number in the text | `scripts/article_numbers.py` prints them from the files above |
| All figures | `scripts/article_figures.py` draws figures 1 to 3, 5, 7, 8, 10, 13 and 15 and collects the rest: Figure 12 and the overlaps from `scripts/article_locations_map.py`; Figures 11 and 14 from `scripts/city_map.py` and Figure 16 from `scripts/stable_look.py`, all from the three-seed maps in `outputs/israel/city_ens3/`; Figures 4, 6 and 9 from the OpenEarthMap steps (`reports/figures/`, `outputs/figures/`) |
| Full run-by-run record | `outputs/PROJECT_REPORT.md` |
