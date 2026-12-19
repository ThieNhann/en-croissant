import {
  Alert,
  Badge,
  Button,
  Group,
  Loader,
  Paper,
  ScrollArea,
  Stack,
  Table,
  Text,
} from "@mantine/core";
import { IconAlertCircle } from "@tabler/icons-react";
import { useAtomValue } from "jotai";
import { useContext, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useStore } from "zustand";
import type { GoMode } from "@/bindings";
import { TreeStateContext } from "@/components/common/TreeStateContext";
import {
  activeTabAtom,
  enginesAtom,
  gameOverReportModeAtom,
  gameOverReportValueAtom,
  referenceDbAtom,
} from "@/state/atoms";
import { cancelReport, runReport } from "@/state/store/reports";
import { ANNOTATION_INFO, isBasicAnnotation } from "@/utils/annotation";
import { getGameStats } from "@/utils/chess";
import type { LocalEngine } from "@/utils/engines";

export function GameOverReport() {
  const { t } = useTranslation();
  const activeTab = useAtomValue(activeTabAtom);
  const engines = useAtomValue(enginesAtom);
  const speedMode = useAtomValue(gameOverReportModeAtom);
  const speedValue = useAtomValue(gameOverReportValueAtom);
  const referenceDb = useAtomValue(referenceDbAtom);
  const store = useContext(TreeStateContext)!;

  const root = useStore(store, (s) => s.root);
  const inProgress = useStore(store, (s) => s.report.inProgress);
  const goToAnnotation = useStore(store, (s) => s.goToAnnotation);

  const localEngines = useMemo(
    () => (engines ?? []).filter((e): e is LocalEngine => e.type === "local"),
    [engines],
  );
  const defaultEngine = localEngines[0];

  const stats = useMemo(() => getGameStats(root), [root]);
  const hasAnnotations =
    Object.values(stats.whiteAnnotations).some(Boolean) ||
    Object.values(stats.blackAnnotations).some(Boolean);

  const triggeredRef = useRef(false);

  useEffect(() => {
    if (!activeTab || !defaultEngine) return;
    if (triggeredRef.current) return;
    if (stats.totalMoves === 0 || stats.evaluatedMoves > 0 || inProgress) return;

    triggeredRef.current = true;
    const goMode: GoMode =
      speedMode === "Time"
        ? { t: "Time", c: Math.max(10, speedValue) }
        : { t: "Depth", c: Math.max(1, speedValue) };

    const engineSettings = (defaultEngine.settings ?? []).map((s) => ({
      ...s,
      value: s.value?.toString() ?? "",
    }));

    void runReport(activeTab, store, {
      engine: defaultEngine.path,
      goMode,
      settings: {
        annotateNovelties: false,
        referenceDb,
        reversed: false,
      },
      engineSettings,
      showVariations: false,
    });
  }, [
    activeTab,
    defaultEngine,
    inProgress,
    referenceDb,
    speedMode,
    speedValue,
    stats.evaluatedMoves,
    stats.totalMoves,
    store,
  ]);

  useEffect(() => {
    return () => {
      if (activeTab) {
        cancelReport(activeTab);
      }
    };
  }, [activeTab]);

  if (!defaultEngine) {
    return (
      <Alert
        variant="light"
        color="yellow"
        icon={<IconAlertCircle size={16} />}
        p="xs"
      >
        <Text size="xs">
          Không tìm thấy engine nào. Vui lòng tải một engine (ví dụ: Stockfish) trong mục Engines để xem đánh giá nước đi.
        </Text>
      </Alert>
    );
  }

  if (stats.totalMoves === 0) {
    return null;
  }

  return (
    <Paper withBorder px="xs" py={6}>
      <Stack gap={6}>
        <Group justify="space-between" align="center">
          <Text size="xs" fw={600}>
            {t("Board.Analysis.MoveQuality", "Move Quality")} ({defaultEngine.name})
          </Text>
          {inProgress ? (
            <Group gap={6}>
              <Loader size="xs" />
              <Text size="xs" c="dimmed">
                {stats.evaluatedMoves}/{stats.totalMoves}
              </Text>
            </Group>
          ) : (
            <Text size="xs" c="dimmed">
              {speedMode === "Time" ? `${speedValue}ms/move` : `Depth ${speedValue}`}
            </Text>
          )}
        </Group>

        {(hasAnnotations || stats.evaluatedMoves > 0 || !inProgress) && (
          <ScrollArea.Autosize mah={220} offsetScrollbars>
            <Table verticalSpacing={2} horizontalSpacing={4}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th fz="xs">{t("Board.Analysis.MoveQuality", "Move Quality")}</Table.Th>
                  <Table.Th ta="center" w="22%" fz="xs">
                    {t("Common.WHITE")}
                  </Table.Th>
                  <Table.Th ta="center" w="22%" fz="xs">
                    {t("Common.BLACK")}
                  </Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {Object.keys(ANNOTATION_INFO)
                  .filter(isBasicAnnotation)
                  .map((annotation) => {
                    const { name, color, translationKey } = ANNOTATION_INFO[annotation];
                    const label = translationKey ? t(`Annotate.${translationKey}`) : name;
                    const active =
                      stats.whiteAnnotations[annotation] + stats.blackAnnotations[annotation] > 0;
                    return (
                      <Table.Tr key={annotation}>
                        <Table.Th scope="row">
                          <Group gap="xs" wrap="nowrap">
                            <Badge
                              variant="light"
                              color={active ? color : "gray"}
                              w={28}
                              size="xs"
                              px={0}
                              style={{ flexShrink: 0 }}
                            >
                              {annotation}
                            </Badge>
                            <Text size="xs" c={active ? undefined : "dimmed"} truncate>
                              {label}
                            </Text>
                          </Group>
                        </Table.Th>
                        {(["white", "black"] as const).map((side) => {
                          const count = (
                            side === "white" ? stats.whiteAnnotations : stats.blackAnnotations
                          )[annotation];
                          return (
                            <Table.Td key={side} ta="center">
                              {count ? (
                                <Button
                                  size="compact-xs"
                                  variant="light"
                                  color={color}
                                  fullWidth
                                  px={0}
                                  c="var(--mantine-color-text)"
                                  onClick={() => goToAnnotation(annotation, side)}
                                >
                                  {count}
                                </Button>
                              ) : (
                                <Text size="xs" c="dimmed">
                                  0
                                </Text>
                              )}
                            </Table.Td>
                          );
                        })}
                      </Table.Tr>
                    );
                  })}
              </Table.Tbody>
            </Table>
          </ScrollArea.Autosize>
        )}
      </Stack>
    </Paper>
  );
}
