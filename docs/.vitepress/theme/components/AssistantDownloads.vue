<script setup lang="ts">
import { data as downloads } from './assistants.data'
</script>

<template>
  <div class="assistants">
    <div v-for="item in downloads" :key="item.platform" class="platform">
      <div class="heading">
        <strong>{{ item.name }}</strong>
        <span v-if="item.platform === 'macos-universal2'" class="beta">内测</span>
        <span class="version">v{{ item.version }}</span>
      </div>
      <span class="compat">{{ item.requirements }}</span>
      <a class="download" :href="item.path"
         :download="`MyAutoAPI接入助手-v${item.version}-${item.platform}.${item.format.toLowerCase()}`"
         :aria-label="`下载 ${item.name} 接入助手 v${item.version}`">
        <span aria-hidden="true">↓</span> 下载 {{ item.name }} 版
      </a>
      <div class="metadata">
        <span>{{ item.format }} · {{ item.size }} MB</span>
        <a :href="item.manifest" target="_blank" rel="noopener"
           :aria-label="`查看 ${item.name} 版 SHA-256 校验值`">SHA-256</a>
      </div>
    </div>
  </div>
</template>

<style scoped>
.assistants {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 266px), 1fr));
  gap: 14px;
  margin: 22px 0 14px;
}
.platform {
  display: flex;
  flex-direction: column;
  padding: 20px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  background: var(--vp-c-bg-soft);
  font-size: 15px;
  line-height: 1.55;
}
.heading, .metadata { display: flex; align-items: center; gap: 9px; }
.heading strong { font-size: 23px; }
.version { margin-left: auto; font-variant-numeric: tabular-nums; }
.beta { padding: 1px 8px; border-radius: 6px; color: var(--vp-c-brand-1); background: var(--vp-c-brand-soft); font-size: 13px; }
.compat, .version, .metadata { color: var(--vp-c-text-2); }
.compat { margin: 5px 0 18px; }
.platform .download {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin-top: auto;
  padding: 10px;
  border-radius: 8px;
  font-size: 17px;
  text-decoration: none;
  color: white;
  background: #915020;
}
.platform .download:hover { background: #733c14; }
.platform:last-child .download { background: #266354; }
.platform:last-child .download:hover { background: #194b3f; }
.metadata { justify-content: space-between; margin-top: 12px; font-size: 14px; }
</style>
