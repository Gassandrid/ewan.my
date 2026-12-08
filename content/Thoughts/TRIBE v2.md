---
source:
  - https://ai.meta.com/blog/tribe-v2-brain-predictive-foundation-model/
  - https://ai.meta.com/research/publications/a-foundation-model-of-vision-audition-and-language-for-in-silico-neuroscience/
image: https://www.google.com/s2/favicons?domain=https://ai.meta.com/blog/tribe-v2-brain-predictive-foundation-model/&sz=256
class:
  - website
  - note
tags:
  - cs/ai
  - comp-neuro/models
  - research
related:
  - "[[Zuna]]"
date: 2026-03-30T09:53:06-04:00
updated: 2026-11-20T22:15:59-05:00
description: A Predictive Foundation Model Trained to Understand How the Human Brain Processes Complex Stimuli
---

Foundation model trained with [[NeuralSet]] for predicting [[fMRI]] activations conditioned on embedded semantic stimulus; could be video via [[V-JEPA 2.1]], audio via wav2vec, text via llama, or Bert for images.

What makes this model of particular interest is the idea of [[In Silico]] experimentation; given that we have a reasonable approximation for human spatial brain activity, we can probe the model/stimulus for changes in its output.

- I explored this a bit in [[Maximizing Activation through Differentiable Content Consumption]], like others, where we walk the gradient on a frozen tribe v2 to turn the objective arround: producing video stimulus that create the maximum possible activation in a given region of the brain.
	- This is also being explored in new papers like **[NEvo](https://nevo-project.epfl.ch/)**
- also a good example of [[NeuralSet]] being used, very good library for which I have had a lot of fun with. would love to explore applications for foundation models synthesizing sparse signals
- **architecture**
	- semantic encoders
		- text: Llama-3.2-3B embeddings using word-timed transcripts
		- audio: Wav2Vec-BERT embeddings using audio chunks
		- video: [[mur-labadiaVJEPA21Unlocking2026|VJEPA2]] embeddings from 4s video windows
	- target: fMRI extracted at 1 Hz, offset by 5s for hemodynamic lag
