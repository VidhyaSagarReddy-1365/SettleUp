package com.settleup.settle.dto.response;

/**
 * Standard API response envelope returned by all SettleUp REST endpoints.
 *
 * @param success indicates whether the operation succeeded
 * @param message human-readable summary of the outcome
 * @param data    optional response payload (null on errors or void actions)
 * @param <T>     type of the response payload
 */
public record ApiResponse<T>(
        boolean success,
        String message,
        T data
) {
    /**
     * Creates a successful response containing a message and data payload.
     *
     * @param message descriptive success message
     * @param data    response payload
     * @param <T>     payload type
     * @return wrapped ApiResponse
     */
    public static <T> ApiResponse<T> ok(String message, T data) {
        return new ApiResponse<>(true, message, data);
    }

    /**
     * Creates a successful response with no data payload.
     *
     * @param message descriptive success message
     * @return wrapped ApiResponse with null data
     */
    public static ApiResponse<Void> ok(String message) {
        return new ApiResponse<>(true, message, null);
    }

    /**
     * Creates an error response with no data payload.
     *
     * @param message descriptive error message
     * @param <T>     payload type
     * @return wrapped error ApiResponse
     */
    public static <T> ApiResponse<T> error(String message) {
        return new ApiResponse<>(false, message, null);
    }
}
