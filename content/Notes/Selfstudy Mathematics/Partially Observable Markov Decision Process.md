---
date: 2026-03-30T10:19:00-04:00
updated: 2026-12-18T21:33:42-08:00
class:
  - note
tags:
source:
related:
author:
description:
aliases:
  - POMDP
---

- extension of [[Markov Decision Process]] where there is no direct access to current env state, can be ambigouous/incomplete or noisy observations

defined by the tuple:

$$
\mathcal{P} = (S,A,T,R, \Omega, O, \gamma)
$$

where:

- $S$ is the set of possible env states
- $A$ is the set of possible actions
- $T(s'|s,a)$ state transition [[Probability]]
- $R(s,a)$ reward function
- $\Omega$ set of possible observations
- $O(o|s',a)$ observation probabilty
- $\gamma$ discount factor for the future rewards

primary extensions here are just the observation space/model from an MDP. of course, underlying dynamics are still markovian

$$
P(s_{t+1} | s_{0:t},a_{0:t}) = P(s_{t+1}|s_{t},a_{t})
$$

but this does not imply that the **sequence of observations** themselves are markovian. that is, knowing current observations may not be sufficient evidence in predicting the next event, highlighting importance of memory.

## Belief State

because $s_{t}$ not directly observable by agent, it must maintain a probability distribution over all possible states whcih is called the **belief state**.

$$
b_{t}(s) = P(s_{t} = s | o_{0:t}, a_{0:t-1})
$$

instead of knowing its exact position in the state space, agent will instead maintain a distribution representing where it thinks it could possibly be.

we update this belief state through [[Bayesian Inference]] when new observations are received:

$$
b_{t+1}(s') = \eta \underbrace{ O(o_{t+1 | s' , a_{t}}) }_{ \text{observation likelyhood} } \underbrace{ \sum_{s\in S} T(s' | s, a_{t}) b_{t} (s) }_{ \text{predicted belief} }
$$

- **prediction** step: given my prior belief along with action i just did, what do i expect world to look like now?
- **correction** step: given my new sensory observation, how should i revise said prediction?

very similar to bayesian filtering examples one might be familiar with like [[Kalman Filter]]s and [[Hidden Markov Models]].

## Making Said Decisions under Uncertainty

regarding policy learning, favor a policy over belief states instead of one over environmental states:

$$
\pi(a|b)
$$

objective here is still maximizing expected cumalative discounted reward though:

$$
\max_{\pi} \mathbb{E}_{\pi} \left[ \sum_{t=0}^\infty \gamma^t r_{t} \right] 
$$

this has the really nice emergent property of **actions being valueble purely because they produce information**. now do you see why this relates/implements [[Free Energy Principle]]/[[Active Inference]]? also just general [[information theory]] ideas of [[Compression is Intelligence]].

similar terminology is used here, **active sensing** can favor actions that reduce uncertainty for later decisions without being directly goal oriented. creates the distinction of **instrumental actions** for goal seeking and **epistemic actions** for information acquisition.

> "POMDPs are a generalization of [[State Space Models]]" - quite like this 
>
> ![[pomdpSSM.png]]
