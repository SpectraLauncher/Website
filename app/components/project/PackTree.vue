<script setup lang="ts">
defineProps<{ nodes: PackTreeNode[], nested?: boolean }>()

const { t } = useI18n()

// A pack can hold thousands of files, so a folder's contents are built only
// once somebody opens it.
const opened = ref(new Set<string>())

function toggle(path: string, event: Event) {
  if ((event.target as HTMLDetailsElement).open) opened.value.add(path)
}

const ROW = 'flex items-center gap-2 rounded-md px-2 py-1.5'
const NAME = 'min-w-0 flex-1 truncate font-mono text-xs'
const META = 'w-20 shrink-0 text-right font-mono text-[11px] text-dimmed'
</script>

<template>
  <ul :class="nested ? 'ml-[15px] border-l border-raised-line pl-2' : ''">
    <li v-for="node in nodes" :key="node.path">
      <details v-if="!node.entry" @toggle="toggle(node.path, $event)">
        <summary :class="[ROW, 'cursor-pointer list-none hover:bg-white/5 [&::-webkit-details-marker]:hidden']">
          <UIcon name="i-uil-angle-right" class="size-4 shrink-0 text-dimmed transition-transform [details[open]>summary>&]:rotate-90" />
          <UIcon name="i-uil-folder" class="size-4 shrink-0 text-primary" />
          <span :class="[NAME, 'text-highlighted']">{{ node.name }}</span>
          <span class="hidden shrink-0 text-[11px] text-dimmed sm:inline">
            {{ t('catalog.fileCount', node.files, { n: node.files }) }}
          </span>
          <span :class="META">{{ fileSize(node.size) }}</span>
        </summary>
        <PackTree v-if="opened.has(node.path)" :nodes="node.children" nested />
      </details>

      <div v-else :class="ROW">
        <span class="size-4 shrink-0" />
        <UIcon
          :name="node.entry.source === 'download' ? 'i-uil-cloud-download' : 'i-uil-file'"
          class="size-4 shrink-0 text-dimmed"
          :title="t(node.entry.source === 'download' ? 'catalog.version.fromDownload' : 'catalog.version.fromPack')"
        />
        <span :class="[NAME, 'text-default']">{{ node.name }}</span>
        <span
          v-if="node.entry.side"
          class="shrink-0 rounded border border-raised-line px-1.5 text-[10px] font-semibold text-muted"
        >{{ t(`catalog.environments.${node.entry.side}`, node.entry.side) }}</span>
        <span :class="META">{{ fileSize(node.size) }}</span>
      </div>
    </li>
  </ul>
</template>
