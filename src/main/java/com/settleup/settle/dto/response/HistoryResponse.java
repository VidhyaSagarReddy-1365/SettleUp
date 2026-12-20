package com.settleup.settle.dto.response;

import java.util.List;

/**
 * Response envelope payload for {@code GET /api/v1/history}.
 *
 * @param items      chronologically sorted matching history entries
 * @param totalCount total number of matching entries
 */
public record HistoryResponse(
        List<HistoryItemResponse> items,
        int totalCount
) {
}
