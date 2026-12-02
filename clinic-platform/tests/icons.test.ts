import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as icons from "@/components/icons";

describe("icons", () => {
  it("every icon has a built-in size, so a missing size class can't stretch it", () => {
    for (const [name, Icon] of Object.entries(icons)) {
      const html = renderToStaticMarkup(createElement(Icon as React.FC<{ className?: string }>, { className: "text-muted" }));
      assert.match(html, /<svg[^>]*\swidth="1[68]"[^>]*\sheight="1[68]"/, `${name} needs width and height`);
    }
  });
});
