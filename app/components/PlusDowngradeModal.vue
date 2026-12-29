<template>
  <UModal
    :title="$t('plus_downgrade_confirm_title')"
    :description="$t('plus_downgrade_confirm_description')"
    :dismissible="!isDowngrading"
    :close="!isDowngrading"
    :ui="{ footer: 'flex justify-end gap-3' }"
  >
    <template #body>
      <div
        class="text-sm text-muted"
        v-text="$t('plus_downgrade_period_note')"
      />
    </template>

    <template #footer>
      <UButton
        :label="$t('common_cancel')"
        variant="outline"
        color="neutral"
        :disabled="isDowngrading"
        @click="emit('close', false)"
      />
      <UButton
        :label="$t('plus_downgrade_submit_button')"
        color="error"
        :loading="isDowngrading"
        @click="handleConfirm"
      />
    </template>
  </UModal>
</template>

<script setup lang="ts">
const emit = defineEmits<{ close: [isDowngraded: boolean] }>()

const { t: $t } = useI18n()

const { isDowngrading, handleDowngrade } = usePlusDowngrade()

async function handleConfirm() {
  const isDowngraded = await handleDowngrade()
  if (isDowngraded) emit('close', true)
}
</script>
