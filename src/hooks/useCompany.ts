import { useEffect, useState } from "react";

export interface Company {
    id: string;
    name: string;
    registrationNumber: string;
    tinNumber: string;
    wcfNumber: string;
    phone: string;
    email: string;
    city: string;
    address: string;
    departments: string[];
    jobTitles: string[];
    employmentTypes: string[];
}

export type CompanyInput = Omit<Company, "id">;

export const emptyCompany: CompanyInput = {
    name: "",
    registrationNumber: "",
    tinNumber: "",
    wcfNumber: "",
    phone: "",
    email: "",
    city: "",
    address: "",
    departments: [],
    jobTitles: [],
    employmentTypes: [],
};

const STORAGE_KEY = "payroll_companies";

function load(): Company[] {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        const parsed = saved ? JSON.parse(saved) : [];

        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

export function useCompanies() {
    const [companies, setCompanies] = useState<Company[]>(load);

    useEffect(() => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(companies));
    }, [companies]);

    const clean = (input: CompanyInput, ignoreId?: string): CompanyInput => {
        const name = input.name.trim();

        if (!name) throw new Error("Enter the company name.");

        const email = input.email.trim();

        if (email && !/^\S+@\S+\.\S+$/.test(email)) {
            throw new Error("Enter a valid email address");
        }

        const duplicate = companies.some((company) => company.id !== ignoreId && company.name.toLowerCase() === name.toLowerCase());

        if (duplicate) throw new Error(`"$name" is already registered.`);

        return {
            name, 
            registrationNumber: input.registrationNumber.trim(),
            tinNumber: input.tinNumber.trim(),
            wcfNumber: input.wcfNumber.trim(),
            phone: input.phone.trim(),
            email,
            city: input.city.trim(),
            address: input.address.trim(),
            departments: input.departments,
            jobTitles: input.jobTitles,
            employmentTypes: input.employmentTypes,
        };
    };

    const addCompany = (input: CompanyInput) => {
        const cleaned = clean(input);
        setCompanies((current) => [
            ...current,
            { id: crypto.randomUUID(), ...cleaned },
        ]);
    };

    const updatedCompany = (id: string, input: CompanyInput) => {
        const cleaned = clean(input, id);

        setCompanies((current) => current.map((company) => company.id === id ? {...company, ...cleaned }: company));
    };

    const deleteCompany = (id: string) => {
        setCompanies((current) => current.filter((company) => company.id !== id));
    }

    return { companies, addCompany, updatedCompany, deleteCompany };
}