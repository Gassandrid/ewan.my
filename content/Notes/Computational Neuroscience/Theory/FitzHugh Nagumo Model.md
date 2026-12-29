---
class:
  - note
tags:
  - comp-neuro/models
  - math/dynamical-systems
  - math/calculus/differential/ode
source:
related:
author:
description:
aliases:
date: 2026-12-19T08:00:09-08:00
updated: 2026-12-22T23:21:01-08:00
---

Much like the [[Morris-Lecar Model]], it is a simplified version of the [[Hodgkin Huxley Model]], which have strenths in different areas. 

- FHN is much more analytically tractable, especially for phase plane geometry work and large sclae network simulations
- Morris lecar less tractable, but retains more of the salient feature of biological plausibility, which make its 2d phase plane visualizations well suited for biological explanation work and fun but less computationally efficient visualizatoin

$$
\begin{align*}
\dot{v} &= v - \frac{v^3}{3} - w + RI_{ext} \\
\tau \dot{w} &= v + a - bw
\end{align*}
$$
