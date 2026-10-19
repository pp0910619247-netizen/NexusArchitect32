import {
  LOCK_RELEASE_BPS,
  LOCK_TRANCHE_COUNT,
  SALE_ROUNDS,
  SALE_TOTAL_DAYS,
  TOTAL_SUPPLY_NEX,
  formatUsdMicro,
  roundAllocationNex,
  roundEndDay,
  roundRaiseUsdMicro,
  roundStartDay,
  saleTotals,
  trancheNex,
  trancheReleaseMonth,
} from '@nexus/shared';
import { ScrollView, StyleSheet, View } from 'react-native';

import { SectionCard } from '@/components/section-card';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatNexCount } from '@/lib/format';
import { useTranslation } from '@/providers/language-provider';

/**
 * Project tab (globe) — the same story the website tells: what Nexus Architect
 * is, and exactly how the public sale is structured.
 *
 * Every number is read from `@nexus/shared` (§4 tokenomics + the sale
 * schedule), so the app and the explorer can never drift apart.
 */
export default function ProjectScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const totals = saleTotals();

  const pillars = [
    ['project.pillarMining', 'project.pillarMiningText'],
    ['project.pillarAgent', 'project.pillarAgentText'],
    ['project.pillarTreasury', 'project.pillarTreasuryText'],
  ] as const;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <SectionCard title={t('app.name')}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('project.tagline')}
        </ThemedText>
        <ThemedText type="small">{t('project.intro')}</ThemedText>
        <View style={styles.row}>
          <ThemedText type="small" themeColor="textSecondary">
            {t('common.nexTicker')}
          </ThemedText>
          <ThemedText type="code">
            {`${formatNexCount(TOTAL_SUPPLY_NEX)} ${t('common.nexTicker')}`}
          </ThemedText>
        </View>
      </SectionCard>

      {pillars.map(([titleKey, bodyKey]) => (
        <SectionCard key={titleKey} title={t(titleKey)}>
          <ThemedText type="small">{t(bodyKey)}</ThemedText>
        </SectionCard>
      ))}

      <SectionCard title={t('project.sale')}>
        <ThemedText type="small" themeColor="textSecondary">
          {t('project.saleIntro')}
        </ThemedText>
        {SALE_ROUNDS.map((round) => (
          <View key={round.round} style={[styles.round, { borderTopColor: theme.border }]}>
            <ThemedText type="smallBold">{t(round.nameKey)}</ThemedText>
            <View style={styles.row}>
              <ThemedText type="small" themeColor="textSecondary">
                {t('project.allocation')}
              </ThemedText>
              <ThemedText type="small">
                {`${formatNexCount(roundAllocationNex(round))} ${t('common.nexTicker')}`}
              </ThemedText>
            </View>
            <View style={styles.row}>
              <ThemedText type="small" themeColor="textSecondary">
                {t('project.price')}
              </ThemedText>
              <ThemedText type="code">{`$${formatUsdMicro(round.priceUsdMicro)}`}</ThemedText>
            </View>
            <View style={styles.row}>
              <ThemedText type="small" themeColor="textSecondary">
                {t('project.target')}
              </ThemedText>
              <ThemedText type="code">{`$${formatUsdMicro(roundRaiseUsdMicro(round))}`}</ThemedText>
            </View>
            <View style={styles.row}>
              <ThemedText type="small" themeColor="textSecondary">
                {t('project.window')}
              </ThemedText>
              <ThemedText type="small">
                {`${t('project.dayUnit')} ${roundStartDay(round)}–${roundEndDay(round)}`}
              </ThemedText>
            </View>
          </View>
        ))}
        <View style={styles.row}>
          <ThemedText type="smallBold">{t('project.saleTotal')}</ThemedText>
          <ThemedText type="code">
            {`${formatNexCount(totals.allocationNex)} ${t('common.nexTicker')} · $${formatUsdMicro(totals.targetRaiseUsdMicro)}`}
          </ThemedText>
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {`${t('project.dayUnit')} 1–${SALE_TOTAL_DAYS}`}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('project.unsoldRule')}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('project.proceeds')}
        </ThemedText>
      </SectionCard>

      <SectionCard title={t('project.lockTitle')}>
        <View style={styles.row}>
          <ThemedText type="small" themeColor="textSecondary">
            {`${(LOCK_RELEASE_BPS / 100n).toString()}% × ${LOCK_TRANCHE_COUNT.toString()}`}
          </ThemedText>
          <ThemedText type="code">
            {`${formatNexCount(trancheNex())} ${t('common.nexTicker')}`}
          </ThemedText>
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {t('project.lock')}
        </ThemedText>
        <ThemedText type="code">
          {Array.from({ length: Number(LOCK_TRANCHE_COUNT) }, (_, index) =>
            trancheReleaseMonth(index).toString(),
          ).join(' → ')}
        </ThemedText>
      </SectionCard>

      <SectionCard title={t('project.explorer')}>
        <ThemedText type="small">{t('project.explorerHint')}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {t('project.networkNote')}
        </ThemedText>
      </SectionCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: Spacing.three,
    gap: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
  },
  round: {
    gap: Spacing.one,
    borderTopWidth: 1,
    paddingTop: Spacing.two,
  },
});
