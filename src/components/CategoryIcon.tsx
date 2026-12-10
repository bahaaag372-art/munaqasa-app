import React from 'react';
import {
  Armchair,
  Building2,
  Car,
  GraduationCap,
  Hammer,
  HeartPulse,
  Laptop,
  PartyPopper,
  Printer,
  Shirt,
  ShoppingBag,
  Smartphone,
  Sun,
  Truck,
  Utensils,
  Wrench,
} from 'lucide-react';

export interface CategoryIconOption {
  name: string;
  label: string;
}

export const CATEGORY_ICON_OPTIONS: CategoryIconOption[] = [
  { name: 'Wrench', label: 'صيانة وأدوات' },
  { name: 'Hammer', label: 'تعهدات وإكساء' },
  { name: 'ShoppingBag', label: 'مشتريات وتجهيزات' },
  { name: 'Armchair', label: 'أبواب وأثاث' },
  { name: 'Truck', label: 'نقل وشحن' },
  { name: 'Building2', label: 'شركات ومشاريع' },
  { name: 'Car', label: 'سيارات ومركبات' },
  { name: 'Sun', label: 'طاقة شمسية' },
  { name: 'Smartphone', label: 'إلكترونيات' },
  { name: 'Laptop', label: 'كمبيوتر' },
  { name: 'Printer', label: 'طباعة' },
  { name: 'Utensils', label: 'مطاعم وضيافة' },
  { name: 'Shirt', label: 'ألبسة' },
  { name: 'HeartPulse', label: 'رعاية صحية' },
  { name: 'PartyPopper', label: 'مناسبات' },
  { name: 'GraduationCap', label: 'تعليم' },
];

interface CategoryIconProps {
  iconName?: string;
  className?: string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  iconName,
  className = 'h-5 w-5',
}) => {
  switch (iconName) {
    case 'Sun':
      return <Sun className={className} />;
    case 'ShoppingBag':
      return <ShoppingBag className={className} />;
    case 'Building2':
      return <Building2 className={className} />;
    case 'Smartphone':
      return <Smartphone className={className} />;
    case 'Armchair':
      return <Armchair className={className} />;
    case 'Printer':
      return <Printer className={className} />;
    case 'Car':
      return <Car className={className} />;
    case 'PartyPopper':
      return <PartyPopper className={className} />;
    case 'Truck':
      return <Truck className={className} />;
    case 'Hammer':
      return <Hammer className={className} />;
    case 'Laptop':
      return <Laptop className={className} />;
    case 'Utensils':
      return <Utensils className={className} />;
    case 'Shirt':
      return <Shirt className={className} />;
    case 'HeartPulse':
      return <HeartPulse className={className} />;
    case 'GraduationCap':
      return <GraduationCap className={className} />;
    case 'Wrench':
    default:
      return <Wrench className={className} />;
  }
};
