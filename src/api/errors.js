// Plain-language messages for failed requests.
export function friendlyError(err, fallback = 'Something went wrong. Please try again.') {
  if (!err) return fallback;
  const server = err?.response?.data?.error || err?.response?.data?.message;
  if (server) return String(server);
  if (err.code === 'ECONNABORTED' || /timeout/i.test(err.message || '')) {
    return 'The server is slow to answer. It may be waking up, so try again in a few seconds.';
  }
  if (!err.response) return "Can't reach the server. Check your internet connection.";
  // The server answered, but without a reason we can show
  const status = err.response.status;
  if (status === 413) return 'The photos are too big to send. Please take them again.';
  if (status === 401) return 'Your sign-in has ended. Please log out and sign in again.';
  if (status >= 500) return `The server had a problem (error ${status}). Please try again in a moment.`;
  return status ? `${fallback} (error ${status})` : fallback;
}

// Short version for the small status line under a header.
export function shortError(err) {
  if (!err) return '';
  if (err.code === 'ECONNABORTED' || /timeout/i.test(err.message || '')) return 'Server is slow';
  if (!err.response) return 'Offline';
  return 'Could not update';
}
