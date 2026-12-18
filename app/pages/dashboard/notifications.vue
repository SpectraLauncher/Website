<script setup lang="ts">
definePageMeta({ layout: 'account' })

const { t } = useI18n()
const localePath = useLocalePath()
const session = useAuthSession()

useHead({ title: () => t('nav.account.notifications') })

watchEffect(() => {
  if (import.meta.client && !session.value.isPending && !session.value.data) {
    navigateTo(localePath('/auth/login'))
  }
})

</script>

<template>
  <div>
    <UiPageHeader :title="t('nav.account.notifications')" />
    <AccountStaffInvite class="mb-4" />
    <AccountNotifications />
  </div>
</template>
