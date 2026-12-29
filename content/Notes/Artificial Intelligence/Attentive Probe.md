---
class:
  - note
tags:
  - cs/ai/interpretability
  - cs/ai/llm/attention
source:
related:
author:
description:
aliases:
date: 2026-12-18T20:58:16-08:00
updated: 2026-12-19T07:59:33-08:00
---

Much like a [[Linear Probe]], serves as a lightweight eval tool for measuring features within a represenation or layer of a frozen model.

- uses a learned attention layer to pool features
- good for capturing some distributed signal, i.e. patch based or multi frame representations whcih oftentimes store fine grained details across spatial/temporal tokens 
- however it is more capable than a linear probe in its modeling ability, whcih as such adds potential for its own expressiveness in accuracy

![[attenProbe.png]]
