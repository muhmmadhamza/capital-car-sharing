import { apiAdminCustomers } from "./api-repository";
import type { AdminCustomerRepository } from "./contracts";

const repo: AdminCustomerRepository = apiAdminCustomers;

export const getCustomers: AdminCustomerRepository["getCustomers"] = (query) => repo.getCustomers(query);
export const getCustomerById: AdminCustomerRepository["getCustomerById"] = (id) => repo.getCustomerById(id);
export const getCustomerBookings: AdminCustomerRepository["getCustomerBookings"] = (id, query) => repo.getCustomerBookings(id, query);
export const changeCustomerStatus: AdminCustomerRepository["changeCustomerStatus"] = (id, action, reason) => repo.changeCustomerStatus(id, action, reason);
