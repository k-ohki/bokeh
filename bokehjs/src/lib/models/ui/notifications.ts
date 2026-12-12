import {UIElement, UIElementView} from "./ui_element"
import type * as p from "core/properties"
import {dom_ready, div, InlineStyleSheet} from "core/dom"
import {Signal} from "core/signaling"

import * as base_css from "styles/base.css"
import * as icons_css from "styles/icons.css"
import * as buttons_css from "styles/buttons.css"
import * as notifications_css from "styles/notifications.css"

export const notifications_el: HTMLElement = (() => {
  const el = div()
  const shadow_el = el.attachShadow({mode: "open"})
  new InlineStyleSheet(base_css.default).install(shadow_el)
  new InlineStyleSheet(icons_css.default).install(shadow_el)
  new InlineStyleSheet(buttons_css.default).install(shadow_el)
  new InlineStyleSheet(notifications_css.default).install(shadow_el)
  const entries_el = div({class: "entries"})
  shadow_el.append(entries_el)
  void dom_ready().then(() => document.body.append(el))
  return entries_el
})()

export class NotificationsView extends UIElementView {
  declare model: Notifications

  override initialize(): void {
    super.initialize()

    this.model.push.connect((message) => {
      const dismiss_el = div({class: "close", title: "Close"})
      const message_el = div({class: message.type}, message.text, dismiss_el)
      notifications_el.append(message_el)
      const clear = () => message_el.remove()
      dismiss_el.addEventListener("click", clear)
      const timeout = message.timeout ?? 5000
      if (isFinite(timeout)) {
        setTimeout(clear, timeout)
      }
    })
  }
}

export namespace Notifications {
  export type Attrs = p.AttrsOf<Props>

  export type Props = UIElement.Props & {}
}

export interface Notifications extends Notifications.Attrs {}

export class Notifications extends UIElement {
  declare properties: Notifications.Props
  declare __view_type__: NotificationsView

  constructor(attrs?: Partial<Notifications.Attrs>) {
    super(attrs)
  }

  readonly push = new Signal<Message, this>(this, "push")

  static {
    this.prototype.default_view = NotificationsView

    this.define<Notifications.Props>(() => ({
    }))
  }
}

type Message = {
  type: "error" | "success"
  text: string
  timeout?: number
}
