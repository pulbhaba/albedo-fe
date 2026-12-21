<template>
  <ul class="flex flex-wrap gap-1.5" :aria-label="$t('adminUsers.badgesLabel', { username: user.username })">
    <li
      v-for="role in user.roles"
      :key="role"
      class="rounded-full bg-blue-2/10 px-2.5 py-0.5 text-xs font-medium text-blue-3"
    >
      {{ roleLabel(role) }}
    </li>
    <li v-if="!user.roles.length && showNoRoles" class="rounded-full bg-black-3 px-2.5 py-0.5 text-xs font-medium text-gray-2">
      {{ $t('account.noRoles') }}
    </li>
    <li
      v-for="state in states"
      :key="state.labelKey"
      class="rounded-full px-2.5 py-0.5 text-xs font-medium"
      :class="STATE_CLASSES[state.tone]"
    >
      {{ $t(state.labelKey) }}
    </li>
  </ul>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import type { AdminUser } from '@/api/adminUsers'
import { AccountState, accountStates, roleLabel } from '@/domain/adminUsers'

const props = withDefaults(defineProps<{
  user: Pick<AdminUser, 'username' | 'roles' | 'enabled' | 'locked'> & Partial<Pick<AdminUser, 'mfaEnabled'>>
  showNoRoles?: boolean
}>(), {
  showNoRoles: true
})

const STATE_CLASSES: Record<AccountState['tone'], string> = {
  active: 'bg-green-1/10 text-green-1',
  disabled: 'bg-red-1/10 text-red-1',
  locked: 'bg-amber-1/10 text-amber-1',
  mfa: 'bg-black-3 text-gray-1'
}

const states = computed(() => accountStates(props.user))
</script>
