import type { MediaFit } from "./Main"
import type { Transition } from "./Show"

export interface Themes {
    name: string
    default?: boolean
    font: { family: string; size: string }
    colors: { [key: string]: string | null }
    border?: { radius?: string }
}

type StyleLayers = "background" | "slide" | "overlays"
export interface Styles {
    name: string
    layers?: StyleLayers[]
    background?: string
    backgroundImage?: string
    clearStyleBackgroundOnText?: boolean
    transition?: { [key: string]: Transition }
    fit?: MediaFit | null
    fitPosition?: "center" | "start" | "end"
    blurAmount?: number
    blurOpacity?: number
    volume?: number
    resolution?: Resolution // pre 1.3.9
    aspectRatio?: AspectRatio
    cropping?: Cropping // pre 1.3.3
    lines?: number
    showAsFaded?: boolean
    lineOpacity?: number // default is 50%
    skipVirtualBreaks?: boolean // break on [_VB] chars only for templates with this option
    template?: string // slide
    templateScripture?: string
    templateScripture_2?: string
    templateScripture_3?: string
    templateScripture_4?: string
    metadata?: Metadata
    scrollingLyrics?: ScrollingLyrics
}

// show the whole song as one continuous sheet that rolls up to the active slide
export interface ScrollingLyrics {
    enabled?: boolean
    highlightColor?: string // color of the active slide text
    position?: number // % from the top where the active slide is placed (default 25)
    previousOpacity?: number // % opacity of slides already shown (default 35)
    groupLabels?: boolean // show group names (Verse, Chorus...) between sections (default true)
    fontSize?: number // override font size (0 = use slide/template size)
    scrollDuration?: number // seconds the roll to the next lines takes (default 1.2)
    backgroundDim?: number // % darkening over the background so the lyrics stand out (default 40)
}

export interface Metadata {
    display?: string
    template?: string // default or last slide only
    templateFirst?: string // first slide only
    templateAll?: string // all slides (old "message")
    ignoreEmpty?: boolean // only display on slides with text content
}

export interface Resolution {
    width: number
    height: number
}
export interface AspectRatio extends Resolution {
    outputResolutionAsRatio?: boolean
    alignPosition?: "center" | "start" | "end"
    fontSizeRatio?: number
}
export interface Cropping {
    top: number
    right: number
    bottom: number
    left: number
    type?: "clip" | "ppt"
}

export interface Dictionary {
    [key: string]: { [key: string]: string } | undefined
}
