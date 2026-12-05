// @vitest-environment happy-dom
import { EditorState } from "@codemirror/state";
import { expect, test } from "vitest";
import { buildExtendedMarkdownLanguage } from "../markdown_parser/parser.ts";
import { classifyTarget as classify, linkAt } from "./targets.ts";

// The page editor is the first `.cm-editor` in these fixtures
const classifyTarget = (target: EventTarget | null) =>
  classify(target, document.querySelector(".cm-editor"));

function dom(html: string, selector: string): Element {
  document.body.innerHTML = html;
  return document.querySelector(selector)!;
}

test("editor text, its margins and the top bar", () => {
  const html = `<div id="sb-top"><button id="b">x</button><span id="t">T</span></div>
    <div class="cm-editor"><div class="cm-gutters" id="g"></div>
    <div class="cm-content" contenteditable="true"><div class="cm-line"><span id="s">hi</span><a id="il" contenteditable="false">L</a></div>
    <div class="widget" contenteditable="false"><p id="w">w</p><input id="wi"></div></div></div>
    <div id="o"></div>`;
  expect(classifyTarget(dom(html, "#s"))).toBe("editor");
  expect(classifyTarget(document.querySelector("#g"))).toBe("editor");
  expect(classifyTarget(document.querySelector("#il"))).toBe("editor");
  expect(classifyTarget(document.querySelector("#w"))).toBe("widget");
  expect(classifyTarget(document.querySelector("#wi"))).toBe("skip");
  expect(classifyTarget(document.querySelector("#b"))).toBe("page");
  expect(classifyTarget(document.querySelector("#t"))).toBe("page");
  expect(classifyTarget(document.querySelector("#o"))).toBe("other");
});

test("another CodeMirror instance keeps the browser's menu", () => {
  const html = `<div class="cm-editor" id="page"><div class="cm-content" contenteditable="true"><div class="cm-line"><span id="p">hi</span></div></div></div>
    <div class="cm-editor" id="console"><div class="cm-gutters" id="cg"></div><div class="cm-content" contenteditable="true"><div class="cm-line"><span id="c">x</span></div></div></div>`;
  dom(html, "#p");
  expect(classifyTarget(document.querySelector("#p"))).toBe("editor");
  expect(classifyTarget(document.querySelector("#c"))).toBe("skip");
  expect(classifyTarget(document.querySelector("#cg"))).toBe("skip");
  // Without a page editor nothing counts as one
  expect(classify(document.querySelector("#p"), null)).toBe("skip");
});

test("Excalidraw, frames, fields, links and dialogs stay native", () => {
  const html = `<div id="a" class="excalidraw"><canvas id="c"></canvas></div>
    <div class="sb-excalidraw-widget"><span id="x">x</span></div>
    <iframe id="f"></iframe><input id="i"><a href="/x" id="l">l</a>
    <div class="sb-modal-box"><span id="m">m</span></div>`;
  dom(html, "#a");
  for (const id of ["c", "a", "x", "f", "i", "l", "m"]) {
    expect(classifyTarget(document.querySelector(`#${id}`))).toBe("skip");
  }
  expect(classifyTarget(null)).toBe("skip");
  expect(classifyTarget(document)).toBe("skip");
});

test("the page title inside the top bar is the page menu even on its input", () => {
  const e = dom(
    '<div id="sb-top"><span id="sb-current-page"><input id="n"></span></div>',
    "#n",
  );
  expect(classifyTarget(e)).toBe("page");
});

const state = (doc: string) =>
  EditorState.create({
    doc,
    extensions: [buildExtendedMarkdownLanguage()],
  });

test("linkAt finds wiki links and URLs", () => {
  const doc =
    "see [[Some Page|alias]] and https://a.example/x, [t](https://b.example) [l](Local/Page) <https://c.example>";
  const s = state(doc);
  expect(linkAt(s, doc.indexOf("Some") + 2)).toEqual({
    kind: "wiki",
    text: "[[Some Page|alias]]",
    name: "Some Page",
  });
  expect(linkAt(s, doc.indexOf("a.example") + 2)).toMatchObject({
    kind: "url",
    url: "https://a.example/x",
    external: true,
  });
  expect(linkAt(s, doc.indexOf("[t]") + 1)).toMatchObject({
    kind: "url",
    url: "https://b.example",
    external: true,
  });
  expect(linkAt(s, doc.indexOf("[l]") + 1)).toMatchObject({
    kind: "url",
    url: "Local/Page",
    external: false,
  });
  expect(linkAt(s, doc.indexOf("c.example") + 1)).toMatchObject({
    kind: "url",
    url: "https://c.example",
  });
  expect(linkAt(s, 1)).toBeUndefined();
});
