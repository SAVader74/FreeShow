<!-- Shows the whole song as one continuous lyric sheet that smoothly rolls up to the active slide (Proclaim style scrolling) -->

<script lang="ts">
    import { onDestroy, tick } from "svelte"
    import type { Styles } from "../../../../types/Settings"
    import type { Item, LayoutRef, OutSlide, Show } from "../../../../types/Show"
    import { groups, showsCache } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { clone } from "../../helpers/array"
    import { setTemplateStyle } from "../../helpers/output"
    import { getGroupName } from "../../helpers/show"
    import { _show } from "../../helpers/shows"

    export let outputId: string
    export let outSlide: OutSlide
    export let currentStyle: Styles
    export let isClearing = false

    type Row = { align: string; lineIndex: number; text: { value: string; style: string }[] }
    type Block = { layoutIndex: number; label: string; rows: Row[] }

    $: settings = currentStyle?.scrollingLyrics || {}
    $: highlightColor = settings.highlightColor || "#FFC840"
    $: position = settings.position ?? 25
    $: previousOpacity = (settings.previousOpacity ?? 35) / 100
    $: groupLabels = settings.groupLabels !== false
    $: fontSize = settings.fontSize || 0
    $: scrollDuration = settings.scrollDuration ?? 1.2
    $: backgroundDim = (settings.backgroundDim ?? 40) / 100

    $: showId = outSlide?.id || ""
    $: layoutId = outSlide?.layout || ""
    $: show = $showsCache[showId] as Show | undefined

    let blocks: Block[] = []
    let cachedKey = ""
    $: {
        // only rebuild the sheet when the song content, layout or style changes (not on every slide change)
        const key = JSON.stringify([showId, layoutId, show?.slides, show?.layouts?.[layoutId]?.slides, currentStyle?.template, groupLabels, $groups])
        if (key !== cachedKey) {
            cachedKey = key
            blocks = getBlocks()
        }
    }

    function getBlocks(): Block[] {
        const currentShow = show
        if (!currentShow || !showId) return []

        const ref: LayoutRef[] = _show(showId).layouts([layoutId]).ref()[0] || []
        const newBlocks: Block[] = []

        ref.forEach((layoutSlide, index) => {
            if (layoutSlide.data?.disabled) return
            const slide = currentShow.slides?.[layoutSlide.id]
            if (!slide) return

            // style the text the same way the normal output would (including any style template override)
            let items: Item[] = clone(slide.items || [])
            items = setTemplateStyle({ id: showId, layout: layoutId, index }, currentStyle, items, outputId)

            const rows: Row[] = []
            items.forEach((item) => {
                if ((item.type || "text") !== "text" || !Array.isArray(item.lines)) return
                item.lines.forEach((line, lineIndex) => {
                    const text = (line.text || []).filter((a) => a.value?.trim()).map((a) => ({ value: a.value, style: a.style || "" }))
                    if (text.length) rows.push({ align: line.align || "", lineIndex, text })
                })
            })
            if (!rows.length) return

            const label = groupLabels && layoutSlide.type === "parent" ? getGroupLabel(currentShow, layoutSlide.id, slide, index) : ""
            newBlocks.push({ layoutIndex: index, label, rows })
        })

        return newBlocks
    }

    // same group name as shown on the slide thumbnails (including group numbers, e.g. "Verse 2")
    function getGroupLabel(currentShow: Show, slideId: string, slide: any, layoutIndex: number) {
        let name: string = slide.group || ""
        const globalGroup = slide.globalGroup && $groups[slide.globalGroup]
        if (globalGroup) name = slide.globalGroup === "none" ? "." : globalGroup.default ? translateText(`groups.${globalGroup.name}`) : globalGroup.name
        if (name === "." || !name) return "" // hidden group name

        return getGroupName({ show: currentShow, showId }, slideId, name, layoutIndex, false, false) || ""
    }

    // active block (if the active slide is hidden/empty, keep the closest previous one in focus)
    $: activeIndex = getActiveIndex(blocks, outSlide?.index ?? -1)
    function getActiveIndex(currentBlocks: Block[], slideIndex: number) {
        let active = -1
        currentBlocks.forEach((block, i) => {
            if (block.layoutIndex <= slideIndex) active = i
        })
        return active
    }

    // active lines inside the active slide (when the style has "Max lines per textbox" set, each click moves through the lines)
    let lineStart: number | null = null
    let lineEnd: number | null = null
    $: updateLineRange(outSlide, currentStyle?.lines)
    function updateLineRange(slide: OutSlide, styleLines: number | undefined) {
        // only use this output's own line position (other outputs update a moment later, which made the sheet overshoot)
        const linesPerStep = Number(styleLines || 0)
        if (!linesPerStep) {
            lineStart = null
            lineEnd = null
            return
        }

        const start = linesPerStep * Math.floor((slide?.line || 0) / linesPerStep)
        lineStart = start
        lineEnd = start + linesPerStep
    }
    function getRowState(blockIndex: number, row: Row, active: number, start: number | null, end: number | null) {
        if (blockIndex < active) return "previous"
        if (blockIndex > active) return ""
        if (start === null || end === null) return "active"
        if (row.lineIndex < start) return "previous"
        if (row.lineIndex < end) return "active"
        return ""
    }

    // SCROLLING

    let container: HTMLDivElement | undefined
    let blockElems: HTMLDivElement[] = []
    let offset = 0
    let animate = false
    let lastShowKey = ""

    $: if (container && blocks && activeIndex !== undefined && lineStart !== undefined && position !== undefined && fontSize !== undefined) updateOffset()
    async function updateOffset() {
        await tick()
        if (!container) return

        // jump straight to position when a new song is shown, roll smoothly within a song
        const showKey = showId + layoutId
        animate = showKey === lastShowKey
        lastShowKey = showKey

        const blockElem = blockElems[Math.max(0, activeIndex)]
        // follow the active lines within a slide, but keep the group name in view when starting a new slide
        const firstActiveRow = lineStart ? blockElem?.querySelector<HTMLElement>(".row.active") : null
        // (both offsets are measured from the top of the sheet)
        const elemTop = firstActiveRow ? firstActiveRow.offsetTop : blockElem?.offsetTop || 0
        const target = (container.clientHeight * position) / 100
        offset = blockElem ? target - elemTop : target
    }

    // re-measure if the output resolution changes
    let resizeObserver: ResizeObserver | null = null
    $: if (container && !resizeObserver) {
        resizeObserver = new ResizeObserver(() => updateOffset())
        resizeObserver.observe(container)
    }
    onDestroy(() => resizeObserver?.disconnect())
</script>

<!-- darken the background so the lyrics stand out -->
<div class="tint" class:clearing={isClearing} style="background-color: rgb(0 0 0 / {backgroundDim});"></div>

<div bind:this={container} class="scrollingLyrics" class:clearing={isClearing} class:customSize={!!fontSize} style="--highlight: {highlightColor};--previous: {previousOpacity};--fontSize: {fontSize}px;--duration: {scrollDuration}s;">
    <div class="sheet" class:animate style="transform: translateY({offset}px);">
        {#each blocks as block, i (block.layoutIndex)}
            <div bind:this={blockElems[i]} class="block">
                {#if block.label}
                    <div class="label">{block.label}</div>
                {/if}

                {#each block.rows as row}
                    {@const state = getRowState(i, row, activeIndex, lineStart, lineEnd)}
                    <div class="row" class:active={state === "active"} class:previous={state === "previous"} style={row.align}>
                        {#each row.text as text}
                            <span style={text.style}>{text.value}</span>
                        {/each}
                    </div>
                {/each}
            </div>
        {/each}
    </div>
</div>

<style>
    .scrollingLyrics {
        position: absolute;
        inset: 0;
        overflow: hidden;

        /* fade lines in at the bottom & out at the top */
        mask-image: linear-gradient(to bottom, transparent 0%, black 14%, black 86%, transparent 100%);

        transition: opacity 0.4s ease;
    }
    .scrollingLyrics.clearing,
    .tint.clearing {
        opacity: 0;
    }

    .tint {
        position: absolute;
        inset: 0;
        transition: opacity 0.4s ease;
    }

    .sheet {
        position: absolute;
        top: 0;
        left: 5%;
        width: 90%;
    }
    .sheet.animate {
        transition: transform var(--duration) cubic-bezier(0.37, 0, 0.25, 1);
    }

    .row {
        transition: opacity 0.4s ease;
    }
    .row.previous {
        opacity: var(--previous);
    }

    .label {
        margin-top: 0.8em;
        text-align: center;
        font-size: 50px;
        font-weight: 800;
        letter-spacing: 2px;
        text-transform: uppercase;
        color: var(--highlight);
        opacity: 0.85;
    }
    .block:first-child .label {
        margin-top: 0;
    }

    .row {
        text-align: center;
        font-size: 80px;
        line-height: 1.3;
        white-space: pre-wrap;
    }

    .row span {
        transition: color 0.3s ease;
    }
    .row.active span {
        color: var(--highlight) !important;
    }

    .customSize .row span {
        font-size: var(--fontSize) !important;
    }
</style>
