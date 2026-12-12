import {Model} from "../model"
import {Notifications} from "models/ui/notifications"
import type * as p from "core/properties"

export namespace DocumentConfig {
  export type Attrs = p.AttrsOf<Props>

  export type Props = Model.Props & {
    notifications: p.Property<Notifications | null>
  }
}

export interface DocumentConfig extends DocumentConfig.Attrs {}

export class DocumentConfig extends Model {
  declare properties: DocumentConfig.Props

  constructor(attrs?: Partial<DocumentConfig.Attrs>) {
    super(attrs)
  }

  static {
    this.define<DocumentConfig.Props>(({Ref, Nullable}) => ({
      notifications: [ Nullable(Ref(Notifications)), () => new Notifications() ],
    }))
  }
}
