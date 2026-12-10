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

    type Row = { align: string; text: { value: string; style: string }[] }
    type Block = { layoutIndex: number; label: string; rows: Row[] }

    $: settings = currentStyle?.scrollingLyrics || {}
    $: highlightColor = settings.highlightColor || "#FFC840"
    $: position = settings.position ?? 25
    $: previousOpacity = (settings.previousOpacity ?? 35) / 100
    $: groupLabels = settings.groupLabels !== false
    $: fontSize = settings.fontSize || 0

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
                item.lines.forEach((line) => {
                    const text = (line.text || []).filter((a) => a.value?.trim()).map((a) => ({ value: a.value, style: a.style || "" }))
                    if (text.length) rows.push({ align: line.align || "", text })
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

    // SCROLLING

    let container: HTMLDivElement | undefined
    let blockElems: HTMLDivElement[] = []
    let offset = 0
    let animate = false
    let lastShowKey = ""

    $: if (container && blocks && activeIndex !== undefined && position !== undefined && fontSize !== undefined) updateOffset()
    async function updateOffset() {
        await tick()
        if (!container) return

        // jump straight to position when a new song is shown, roll smoothly within a song
        const showKey = showId + layoutId
        animate = showKey === lastShowKey
        lastShowKey = showKey

        const elem = blockElems[Math.max(0, activeIndex)]
        const target = (container.clientHeight * position) / 100
        offset = elem ? target - elem.offsetTop : target
    }

    // re-measure if the output resolution changes
    let resizeObserver: ResizeObserver | null = null
    $: if (container && !resizeObserver) {
        resizeObserver = new ResizeObserver(() => updateOffset())
        resizeObserver.observe(container)
    }
    onDestroy(() => resizeObserver?.disconnect())
</script>

<div bind:this={container} class="scrollingLyrics" class:clearing={isClearing} class:customSize={!!fontSize} style="--highlight: {highlightColor};--previous: {previousOpacity};--fontSize: {fontSize}px;">
    <div class="sheet" class:animate style="transform: translateY({offset}px);">
        {#each blocks as block, i (block.layoutIndex)}
            <div bind:this={blockElems[i]} class="block" class:active={i === activeIndex} class:previous={i < activeIndex}>
                {#if block.label}
                    <div class="label">{block.label}</div>
                {/if}

                {#each block.rows as row}
                    <div class="row" style={row.align}>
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
    .scrollingLyrics.clearing {
        opacity: 0;
    }

    .sheet {
        position: absolute;
        top: 0;
        left: 5%;
        width: 90%;
    }
    .sheet.animate {
        transition: transform 0.7s cubic-bezier(0.45, 0, 0.25, 1);
    }

    .block {
        transition: opacity 0.4s ease;
    }
    .block.previous {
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
    .block.active .row span {
        color: var(--highlight) !important;
    }

    .customSize .row span {
        font-size: var(--fontSize) !important;
    }
</style>
