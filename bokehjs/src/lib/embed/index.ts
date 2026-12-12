import type {DocJson} from "../document"
import {Document} from "../document"
import type {ID} from "../core/types"
import {unescape, uuid4} from "../core/util/string"
import {entries} from "core/util/object"
import {isString} from "../core/util/types"
import {defer} from "core/util/defer"
import type {ViewManager} from "core/view_manager"

import type {DocsJson, RenderItem, Roots} from "./json"
import {add_document_standalone} from "./standalone"
import type {EmbedTarget} from "./dom"
import {_resolve_element, _resolve_root_elements} from "./dom"

export type {DocsJson, RenderItem, Roots} from "./json"
export {add_document_standalone, index} from "./standalone"

export type JsonItem = {doc: DocJson, root_id: ID, target_id: ID}

export async function embed_item(item: JsonItem, target?: ID | EmbedTarget): Promise<ViewManager> {
  const docs_json: DocsJson = {}
  const doc_id = uuid4()
  docs_json[doc_id] = item.doc

  if (target == null) {
    target = item.target_id
  }

  const roots: Roots = {[item.root_id]: target}
  const render_item: RenderItem = {roots, root_ids: [item.root_id], docid: doc_id}

  await defer()

  const [views] = await _embed_items(docs_json, [render_item])
  return views
}

export async function embed_items(docs_json: string | DocsJson, render_items: RenderItem[]): Promise<ViewManager[]> {
  await defer()
  return _embed_items(docs_json, render_items)
}

async function _embed_items(docs_json: string | DocsJson, render_items: RenderItem[]): Promise<ViewManager[]> {
  if (isString(docs_json)) {
    docs_json = JSON.parse(unescape(docs_json)) as DocsJson
  }

  const docs: {[key: string]: Document} = {}
  for (const [docid, doc_json] of entries(docs_json)) {
    docs[docid] = Document.from_json(doc_json)
  }

  const views: ViewManager[] = []
  for (const item of render_items) {
    const element = _resolve_element(item)
    const roots = _resolve_root_elements(item)

    if (item.docid != null) {
      views.push(await add_document_standalone(docs[item.docid], element, roots, item.use_for_title))
    } else {
      throw new Error("Error rendering Bokeh items: 'docid' was expected.")
    }
  }

  return views
}
