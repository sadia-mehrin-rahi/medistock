import { configureStore } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { useDispatch, useSelector } from "react-redux";
import authReducer, { loggedIn, loggedOut } from "./authSlice";
import { api } from "./api";

export const store = configureStore({
  reducer: {
    auth: authReducer,
    [api.reducerPath]: api.reducer,
  },
  middleware: (getDefault) => getDefault().concat(api.middleware),
});

// Refetch on window focus / reconnect.
setupListeners(store.dispatch);

// On logout, drop all cached data so the next user never sees the previous user's data.
store.subscribe(
  (() => {
    let lastToken = store.getState().auth.token;
    return () => {
      const token = store.getState().auth.token;
      const justLoggedOut = lastToken && !token;
      // Update before dispatching: dispatch runs this listener again,
      // and it must not see the old token or it would loop forever.
      lastToken = token;
      if (justLoggedOut) store.dispatch(api.util.resetApiState());
    };
  })(),
);

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
export { loggedIn, loggedOut };
