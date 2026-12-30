import gsap from 'gsap'

export function prefersReducedMotion() {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function animateTo(target, vars) {
  if (!target) return null
  if (prefersReducedMotion()) {
    const { duration, delay, ease, ...rest } = vars
    void duration
    void delay
    void ease
    return gsap.set(target, rest)
  }
  return gsap.to(target, { overwrite: 'auto', ...vars })
}

export function animateFromTo(target, fromVars, toVars) {
  if (!target) return null
  if (prefersReducedMotion()) {
    const { duration, delay, ease, ...rest } = toVars
    void duration
    void delay
    void ease
    return gsap.set(target, rest)
  }
  return gsap.fromTo(target, fromVars, { overwrite: 'auto', ...toVars })
}
