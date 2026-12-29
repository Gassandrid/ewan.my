---
date: 2026-06-23T15:07:35-07:00
updated: 2026-12-23T09:23:51-08:00
class:
  - note
tags:
  - transhumanism/self-configuration
  - neuro/cognition
  - research
source:
related:
  - "[[In Silico|In Silico Experimentation]]"
author:
description:
aliases:
  - Stimulus Optimization
---

much of my interest in neural response/foundation models started with [this instagram reel](https://www.instagram.com/p/DZr5Z9luHRK/). someone took [[TRIBE v2]], which predicts the fMRI response to a video, and run an evoluatoinary algorithm of repeatedly adding noise to a video on several different candidates and evaluating, through tribe, whcih drove activity in one specific brian region the most.

I was already thinking about how much say I have in what I end up being interested in ( [[Probing Nurture with Content Consumption]] ). It had occurred to me that I could be a little more deliberate about which math videos I watched. It hadn’t occurred to me that I could *evolve the videos themselves*.

- the differentiable part of the title. usually I keep the video fixed and change the weights of the model to get its prediction closer to the measured [[fMRI]] response. here I freeze the model and follow the gradient back to the pixels to change the video
	- could also start with a perfectly good video and see how little I have to change
	- or just search through a bunch of existing videos. I’d be curious how hard it is to beat the best one I can find

## What Did I Get TRIBE to Do?

i tried this a few times myself, not a very hard setup, but quite interesting. start from pixels, add fourier noise and the latent space of a video generator. Some of the results looked quite alien. I remember being particularly interested in the possibility that there was some pattern I couldn’t make any sense of that my brain would respond very strongly to. But I’d have gotten a video out of the optimization regardless of whether TRIBE was right about my brain.

So I went back to photographs people had actually seen in a scanner. Of the 100 photographs in the Natural Scenes Dataset that elicited the largest response in fusiform face cortex, 79 had a person in them. Of TRIBE’s top 100, 31 had a person in them and 59 had food.

- [[Every Encoder Loves Its Own Images.marimo.py|Every Encoder Loves Its Own Images]]. I fit seven different vision models to the same fMRI data, used each to generate images and had them score each other’s images. each tended to like its own best
	- a classifier could tell which model had guided the generation of an image 48% of the time ( 14% chance )
	- I still don’t know how the people whose data I fit the models to would respond to those images

## Which Images Are Worth Showing Someone?

Say I have two models that do about equally well on photographs. I can spend the next minute of someone’s time in the scanner showing them an image both models are fairly certain will elicit a huge response. Or I can show them one that only one model thinks will do much of anything.

I ended up writing about this in a lot of my PhD applications. I started out wanting to get the models to agree with the brain as closely as possible. But given how little time I have to find out *where* they’re wrong, I’d go quite far out of my way to get them to disagree with one another ( [[Understanding Through Perturbation]] ).

- how much does the measured response vary when I show someone the same photograph twice? is the difference between the two predictions large enough that I could tell them apart?
- expected [[Information|information gain]]. before I show the image, how much do I expect the measurement to change my mind about which model fits better?
- show it, measure the response and use what I learned to pick the next image. what would I show next if *both* were wrong?
- could I tell the models apart in fewer trials this way than by showing ordinary photographs they hadn’t seen during training?

I like the idea that I can run a ridiculous number of experiments [[In Silico|in silico]] for the sake of designing the few I get to run in person.

- [[Letting the Neural Code Speak]]. what would I show someone to get a better idea of what a neuron responds to?
- [[antonelloGenerativeCausalTesting2026|Generative causal testing]]. if I think I know what it is about a story that elicited a response, can I write a new story that does it again?
- [[Drosophilia Project Ideas]]. leave the connectome alone and evolve what the fly sees

## What Would I Show Myself?

I can do a small version of this every time I sit down to [[Typing for Self Configuration Efficacy|type]]. If I’m particularly slow at typing two letters in succession I can give myself words full of that transition for practice. Or I could give myself a word I’ve never typed before to find out whether the same pair of letters still gives me trouble.

- [[Self Configuration For Chess|chess]]. can I recognize the same mistake in a position I haven’t seen before?
- [[Anki Telemetry for Self Configuration Efficacy|anki]]. how long could I have waited before showing myself that card again?

I still like the rather idealistic version of this that got me interested in [[Mapping The Mind]]. Say I want to get to the point where I’ll sit down and work through a math textbook for fun. I have no idea what part of my brain I’d ask TRIBE to light up for that. But I’d love to know what I could have shown myself six months ago that would have made me pick up the book today.
