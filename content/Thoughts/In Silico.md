---
class:
  - note
tags:
  - comp-neuro/models/encoders
  - cs/ai
  - research
source:
  - https://direct.mit.edu/nol/article/5/1/80/114613/Computational-Language-Modeling-and-the-Promise-of
related:
author:
description:
aliases:
  - In Silico Experimentation
date: 2026-09-29T21:27:05-04:00
updated: 2026-12-16T11:24:30-08:00
---

- experiment performed by medium of computation, in the case of biology/experimental sciences it is ones in which some process can be modeled and thus simulated within the computer.
- more recently has seen a redefinition for a new class of "digital twin" deep learning models, which can now serve an interesting use
	- one can imbue a sufficiently complex model with a [[Representation]] of some relationship: say that of a macaque [[Receptive Field]]/visual input to some source of brain activity information like a sharp [[Electrodes]] recording or [[fMRI]] activation data.
	- we make some assumptions that given these models are able to reliably predict brain activity given the associated stimuli, that they contain a substrate of the underlying representation that we ourselves have in the path from receptive field to information processing.
		- this isnt perfect, but that is part of the interesting experiment, as we get to measure divergences between model and human representations of media. [@princeParametricNeuralControl2026] does this and I tried my hand at recreating it under [[Every Encoder Loves Its Own Images.marimo.py|Every Encoder Loves Its Own Images]]
		- [[antonelloGenerativeCausalTesting2026|Generative causal testing]] [@antonelloGenerativeCausalTesting2026] takes the last step out of the computer: explanation found in silico, then tested with new stories on the same people in the scanner
- https://direct.mit.edu/nol/article/5/1/80/114613/Computational-Language-Modeling-and-the-Promise-of
	- "This paradigm promises to combine the interpretability of controlled experiments with the generalizability and broad scope of natural stimulus experiments. We show four examples of simulating language neuroscience experiments in silico and then discuss both the advantages and caveats of this approach."
