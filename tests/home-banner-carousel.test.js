"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

class Element {
  constructor(tagName = "BUTTON") {
    this.tagName = tagName;
    this.hidden = false;
    this.attributes = {};
    this.listeners = {};
    this.classList = {
      values: new Set(),
      toggle: (name, force) => {
        const enabled = force === undefined ? !this.classList.values.has(name) : force;
        if (enabled) this.classList.values.add(name);
        else this.classList.values.delete(name);
        return enabled;
      },
      contains: name => this.classList.values.has(name)
    };
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  removeAttribute(name) { delete this.attributes[name]; }
  addEventListener(name, callback) { (this.listeners[name] ||= []).push(callback); }
  click() { for (const callback of this.listeners.click || []) callback({ target: this }); }
  key(name, target = this) {
    let prevented = false;
    const event = { key: name, target, preventDefault() { prevented = true; } };
    for (const callback of this.listeners.keydown || []) callback(event);
    return prevented;
  }
}

function setup() {
  const slides = [new Element("ARTICLE"), new Element("ARTICLE"), new Element("ARTICLE")];
  const dots = [new Element(), new Element(), new Element()];
  const carousel = new Element("SECTION");
  const prev = new Element();
  const next = new Element();
  const document = {
    activeElement: null,
    querySelector: selector => selector === ".home-carousel" ? carousel : null,
    querySelectorAll: selector => selector === "[data-home-slide]" ? slides : selector === "[data-home-dot]" ? dots : [],
    getElementById: id => id === "homeSlidePrev" ? prev : id === "homeSlideNext" ? next : null
  };
  vm.runInNewContext(fs.readFileSync("js/home-banner-carousel.js", "utf8"), { document });
  return { slides, dots, carousel, prev, next };
}

test("home carousel initializes one visible slide and a current dot", () => {
  const { slides, dots } = setup();
  assert.deepEqual(slides.map(slide => slide.hidden), [false, true, true]);
  assert.equal(dots[0].attributes["aria-current"], "true");
  assert.equal(dots[1].attributes["aria-current"], undefined);
  assert.equal(slides[0].attributes["aria-hidden"], "false");
});

test("carousel arrows and dot controls wrap through slides", () => {
  const { slides, dots, prev, next } = setup();
  next.click();
  assert.deepEqual(slides.map(slide => slide.hidden), [true, false, true]);
  dots[2].click();
  assert.deepEqual(slides.map(slide => slide.hidden), [true, true, false]);
  prev.click();
  assert.deepEqual(slides.map(slide => slide.hidden), [true, false, true]);
  assert.equal(dots[1].attributes["aria-current"], "true");
});

test("left and right arrow keys work throughout the carousel", () => {
  const { slides, carousel } = setup();
  assert.equal(carousel.key("ArrowRight"), true);
  assert.deepEqual(slides.map(slide => slide.hidden), [true, false, true]);
  carousel.key("ArrowLeft");
  assert.deepEqual(slides.map(slide => slide.hidden), [false, true, true]);
});

test("carousel does not hijack arrow keys in form controls", () => {
  const { slides, carousel } = setup();
  const input = new Element("INPUT");
  assert.equal(carousel.key("ArrowRight", input), false);
  assert.deepEqual(slides.map(slide => slide.hidden), [false, true, true]);
});


test("carousel slides and dots expose descriptive accessible labels", () => {
  const { slides, dots } = setup();
  slides.forEach((slide, index) => {
    assert.equal(slide.attributes.role, "group");
    assert.equal(slide.attributes["aria-roledescription"], "slide");
    assert.equal(slide.attributes["aria-label"], `${index + 1} of ${slides.length}`);
    assert.equal(dots[index].attributes["aria-label"], `Show slide ${index + 1} of ${slides.length}`);
  });
});

test("carousel safely leaves incomplete markup untouched", () => {
  const document = {
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null
  };
  assert.doesNotThrow(() => vm.runInNewContext(
    fs.readFileSync("js/home-banner-carousel.js", "utf8"),
    { document }
  ));
});
